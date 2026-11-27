const { pool, demoRestaurantName } = require("../config/db");
const { httpError, getPositiveInteger, getQueryString } = require("./validation");

const millisecondsPerDay = 24 * 60 * 60 * 1000;
const bangkokOffset = 7 * 60 * 60 * 1000;
const sentiments = ["Positive", "Neutral", "Negative"];
const replyStatuses = ["Pending", "Replied"];

const reviewSource = `
    FROM reviews AS r
    JOIN branches AS b ON b.id = r.branch_id
    JOIN restaurants AS restaurant ON restaurant.id = b.restaurant_id
`;

function checkDate(value, name) {
    if (!value) {
        return;
    }
    const date = new Date(`${value}T00:00:00Z`);
    const validFormat = /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value);
    if (!validFormat || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw httpError(400, `${name} must be a valid date in YYYY-MM-DD format.`);
    }
}

// แปลงขอบวันตามเวลาไทยเป็น UTC เพื่อเทียบกับ review_date โดยตรง
function toUtcDayBoundary(date, dayOffset = 0) {
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const utc = new Date(midnight - bangkokOffset + dayOffset * millisecondsPerDay);
    return utc.toISOString().slice(0, 19).replace("T", " ");
}

function getCurrentMonthBounds() {
    const today = new Date(Date.now() + bangkokOffset).toISOString().slice(0, 10);
    return [toUtcDayBoundary(`${today.slice(0, 7)}-01`), toUtcDayBoundary(today, 1)];
}

function getReviewFilter(query) {
    const clauses = ["restaurant.name = ?", "b.google_location_id IS NULL", "r.google_review_id LIKE ?"];
    const values = [demoRestaurantName, "demo-review-%"];

    const branchId = getQueryString(query, "branchId");
    const startDate = getQueryString(query, "startDate");
    const endDate = getQueryString(query, "endDate");
    const rating = getQueryString(query, "rating");
    const sentiment = getQueryString(query, "sentiment");
    const replyStatus = getQueryString(query, "replyStatus");
    const search = getQueryString(query, "search");

    checkDate(startDate, "startDate");
    checkDate(endDate, "endDate");
    if (startDate && endDate && startDate > endDate) {
        throw httpError(400, "startDate must be on or before endDate.");
    }

    if (branchId) {
        clauses.push("r.branch_id = ?");
        values.push(getPositiveInteger(branchId, "branchId"));
    }
    if (startDate) {
        clauses.push("r.review_date >= ?");
        values.push(toUtcDayBoundary(startDate));
    }
    if (endDate) {
        // รวมทั้งวันสิ้นสุดด้วยการใช้ขอบบนเป็นเที่ยงคืนของวันถัดไป
        clauses.push("r.review_date < ?");
        values.push(toUtcDayBoundary(endDate, 1));
    }
    if (rating) {
        clauses.push("r.rating = ?");
        values.push(getPositiveInteger(rating, "rating", 5));
    }
    if (sentiment) {
        if (!sentiments.includes(sentiment)) {
            throw httpError(400, "sentiment must be Positive, Neutral, or Negative.");
        }
        clauses.push("r.sentiment = ?");
        values.push(sentiment);
    }
    if (replyStatus) {
        if (!replyStatuses.includes(replyStatus)) {
            throw httpError(400, "replyStatus must be Pending or Replied.");
        }
        clauses.push("r.reply_status = ?");
        values.push(replyStatus);
    }
    if (search) {
        if (search.length > 200) {
            throw httpError(400, "search must be 200 characters or fewer.");
        }
        // ให้เครื่องหมาย % และ _ ที่ผู้ใช้พิมพ์เป็นตัวอักษรในการค้นหา
        const pattern = `%${search.replace(/[!%_]/g, character => "!" + character)}%`;
        clauses.push("(r.customer_name LIKE ? ESCAPE '!' OR r.comment LIKE ? ESCAPE '!')");
        values.push(pattern, pattern);
    }

    return { sql: `WHERE ${clauses.join(" AND ")}`, values };
}

async function loadReviews(filter, limit, offset = 0, oldestFirst = false) {
    const direction = oldestFirst ? "ASC" : "DESC";
    const [rows] = await pool.execute(`
        SELECT r.id, r.customer_name AS customerName, r.rating, r.comment,
               r.sentiment, r.sentiment_source AS sentimentSource,
               r.reply_status AS replyStatus, r.branch_id AS branchId, b.branch_name AS branch,
               DATE_FORMAT(DATE_ADD(r.review_date, INTERVAL 7 HOUR), '%Y-%m-%d') AS date,
               r.review_date AS reviewDate
        ${reviewSource}
        ${filter.sql}
        ORDER BY r.review_date ${direction}, r.id ${direction}
        LIMIT ? OFFSET ?
    `, [...filter.values, limit, offset]);

    if (!rows.length) {
        return rows;
    }

    // โหลดหมวดของรีวิวทั้งหน้าด้วยคำสั่งเดียว
    const placeholders = rows.map(() => "?").join(", ");
    const [categoryRows] = await pool.execute(`
        SELECT rc.review_id AS reviewId, c.category_name AS category
        FROM review_categories AS rc
        JOIN categories AS c ON c.id = rc.category_id
        WHERE rc.review_id IN (${placeholders})
        ORDER BY c.id
    `, rows.map(row => row.id));

    const categoriesByReview = new Map(rows.map(row => [row.id, []]));
    for (const { reviewId, category } of categoryRows) {
        categoriesByReview.get(reviewId).push(category);
    }

    return rows.map(row => ({ ...row, categories: categoriesByReview.get(row.id) }));
}

module.exports = {
    getCurrentMonthBounds,
    getReviewFilter,
    loadReviews,
    reviewSource,
    sentiments
};
