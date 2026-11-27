const { pool, demoRestaurantName } = require("../config/db");
const { getMockReviewsPage } = require("../data/mockReviews");
const { httpError } = require("../utils/validation");
const { analyzeSentiment } = require("./sentimentService");
const { analyzeCategories, saveReviewCategories } = require("./categoryService");

const syncLockName = "CONCAT('al-saray-review-sync:', MD5(DATABASE()))";

async function loadDemoReviews(connection) {
    const [branches] = await connection.execute(`
        SELECT b.id, b.demo_key AS demoKey
        FROM branches AS b
        JOIN restaurants AS restaurant ON restaurant.id = b.restaurant_id
        WHERE restaurant.name = ? AND b.google_location_id IS NULL AND b.demo_key IS NOT NULL
        ORDER BY b.id
    `, [demoRestaurantName]);
    if (!branches.length) {
        throw httpError(503, "Demo branches are missing. Import database/seed.sql first.");
    }

    const records = [];
    for (const branch of branches) {
        let offset = 0;
        do {
            const page = getMockReviewsPage(branch.demoKey, offset);
            for (const review of page.reviews) {
                records.push({ ...review, branchId: branch.id });
            }
            offset = page.nextOffset;
        } while (offset !== null);
    }
    return records;
}

function readSourceDate(value) {
    const date = new Date(value);
    if (typeof value !== "string" || Number.isNaN(date.getTime()) || date.toISOString() !== value) {
        throw httpError(500, "A demo review has an invalid timestamp.");
    }
    return date;
}

function validateReview(review) {
    const { id, customerName, rating, comment } = review;
    const replyStatus = review.replyStatus ?? "Pending";
    if (typeof id !== "string" || !/^demo-review-sync-[a-z0-9-]{1,80}$/.test(id)) {
        throw httpError(500, "A demo review has an invalid ID.");
    }
    if (typeof customerName !== "string" || !customerName.trim() || customerName.length > 150) {
        throw httpError(500, "A demo review has an invalid customer name.");
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw httpError(500, "A demo review has an invalid rating.");
    }
    if (comment !== null && (typeof comment !== "string" || Buffer.byteLength(comment) > 65535)) {
        throw httpError(500, "A demo review has an invalid comment.");
    }
    if (replyStatus !== "Pending" && replyStatus !== "Replied") {
        throw httpError(500, "A demo review has an invalid reply status.");
    }

    const reviewDate = readSourceDate(review.reviewDate);
    const updatedAt = readSourceDate(review.updatedAt ?? review.reviewDate);
    if (updatedAt < reviewDate) {
        throw httpError(500, "A demo review was updated before it was created.");
    }

    return { ...review, replyStatus, reviewDate, updatedAt };
}

async function saveReview(connection, review, categoryIds) {
    const [rows] = await connection.execute(`
        SELECT id, branch_id AS branchId, customer_name AS customerName, rating, comment,
               sentiment, sentiment_source AS sentimentSource, reply_status AS replyStatus,
               review_date AS reviewDate, google_updated_at AS updatedAt
        FROM reviews WHERE google_review_id = ? FOR UPDATE
    `, [review.id]);
    const previous = rows[0];
    if (previous && previous.branchId !== review.branchId) {
        throw httpError(409, "A demo review ID already belongs to a different branch.");
    }
    if (previous?.updatedAt && previous.updatedAt > review.updatedAt) {
        return "unchanged";
    }

    const analysis = analyzeSentiment(review.comment, review.rating);
    const categories = analyzeCategories(analysis);
    const values = [
        review.customerName, review.rating, review.comment, analysis.sentiment,
        analysis.source, review.replyStatus, review.reviewDate, review.updatedAt
    ];

    if (!previous) {
        // รหัสและเวลาแก้ไขมาจากแหล่งจำลอง คีย์ UNIQUE ในฐานช่วยกันรีวิวซ้ำ
        const [result] = await connection.execute(`
            INSERT INTO reviews (
                branch_id, google_review_id, customer_name, rating, comment, sentiment,
                sentiment_source, reply_status, review_date, google_updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [review.branchId, review.id, ...values]);
        await saveReviewCategories(connection, result.insertId, categories, categoryIds);
        return "inserted";
    }

    const [previousCategories] = await connection.execute(`
        SELECT id, category_id AS categoryId, sentiment
        FROM review_categories WHERE review_id = ?
    `, [previous.id]);
    const categoriesChanged = await saveReviewCategories(
        connection, previous.id, categories, categoryIds, previousCategories
    );
    const previousValues = [
        previous.customerName, previous.rating, previous.comment, previous.sentiment, previous.sentimentSource,
        previous.replyStatus, previous.reviewDate.getTime(), previous.updatedAt?.getTime()
    ];
    const currentValues = values.map(value => value instanceof Date ? value.getTime() : value);
    const reviewChanged = currentValues.some((value, index) => value !== previousValues[index]);

    if (!reviewChanged && !categoriesChanged) {
        return "unchanged";
    }

    await connection.execute(`
        UPDATE reviews SET customer_name = ?, rating = ?, comment = ?, sentiment = ?,
            sentiment_source = ?, reply_status = ?, review_date = ?, google_updated_at = ?,
            synced_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `, [...values, previous.id]);
    return "updated";
}

async function finishRun(connection, run) {
    await connection.execute(`
        UPDATE sync_logs SET status = ?, total_fetched = ?, inserted_count = ?,
            updated_count = ?, error_message = ?, finished_at = ?
        WHERE id = ?
    `, [
        run.status, run.totalFetched, run.insertedCount, run.updatedCount,
        run.errorMessage, run.finishedAt, run.id
    ]);
}

async function runDemoSync(connection, syncType, startedAt) {
    const [result] = await connection.execute(`
        INSERT INTO sync_logs (sync_type, status, started_at) VALUES (?, 'Running', ?)
    `, [syncType, startedAt]);
    const run = {
        id: result.insertId,
        syncType,
        startedAt,
        totalFetched: 0,
        insertedCount: 0,
        updatedCount: 0
    };

    let inTransaction = false;
    try {
        const records = await loadDemoReviews(connection);
        run.totalFetched = records.length;
        const reviews = records.map(validateReview);
        if (new Set(reviews.map(review => review.id)).size !== reviews.length) {
            throw httpError(500, "The demo source returned duplicate review IDs.");
        }

        await connection.beginTransaction();
        inTransaction = true;
        const [categories] = await connection.execute("SELECT id, category_name AS name FROM categories");
        const categoryIds = new Map(categories.map(({ id, name }) => [name, id]));
        for (const review of reviews) {
            const result = await saveReview(connection, review, categoryIds);
            if (result === "inserted") {
                run.insertedCount += 1;
            } else if (result === "updated") {
                run.updatedCount += 1;
            }
        }

        // บันทึกรีวิว หมวด และผลสำเร็จใน transaction เดียวกัน
        const completed = { ...run, status: "Success", errorMessage: null, finishedAt: new Date() };
        await finishRun(connection, completed);
        await connection.commit();
        return completed;
    } catch (error) {
        if (inTransaction) {
            await connection.rollback();
        }
        const errorMessage = error.status ? error.message : "The demo sync could not save review analysis.";
        await finishRun(connection, {
            ...run,
            status: "Failed",
            insertedCount: 0,
            updatedCount: 0,
            errorMessage,
            finishedAt: new Date()
        });
        throw httpError(error.status || 500, errorMessage);
    }
}

async function syncReviews(syncType = "Manual", scheduledFor = null) {
    const connection = await pool.getConnection();
    let locked = false;
    try {
        // ล็อกตามชื่อฐาน เพื่อให้ปุ่มและงานอัตโนมัติไม่ซิงก์พร้อมกันแม้อยู่คนละโปรเซส
        const [rows] = await connection.execute(`SELECT GET_LOCK(${syncLockName}, 0) AS acquired`);
        if (rows[0].acquired !== 1) {
            throw httpError(409, "A review sync is already running. Try again shortly.");
        }
        locked = true;

        const startedAt = new Date();
        await connection.execute(`
            UPDATE sync_logs SET status = 'Failed', error_message = 'The previous sync was interrupted.',
                finished_at = GREATEST(started_at, ?)
            WHERE status = 'Running'
        `, [startedAt]);

        if (scheduledFor) {
            const [completed] = await connection.execute(`
                SELECT id FROM sync_logs
                WHERE status = 'Success' AND sync_type IN ('Scheduled', 'Catch-up') AND started_at >= ?
                LIMIT 1
            `, [scheduledFor]);
            if (completed.length) {
                return null;
            }
        }
        return await runDemoSync(connection, syncType, startedAt);
    } finally {
        if (locked) {
            try {
                await connection.execute(`SELECT RELEASE_LOCK(${syncLockName})`);
                connection.release();
            } catch {
                // อย่าคืน connection ที่อาจยังถือล็อกกลับเข้า pool
                connection.destroy();
            }
        } else {
            connection.release();
        }
    }
}

module.exports = { syncReviews };
