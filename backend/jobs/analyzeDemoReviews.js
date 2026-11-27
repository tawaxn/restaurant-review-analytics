const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });

const { pool } = require("../config/db");
const { getReviewFilter, reviewSource } = require("../utils/reviewQuery");
const { analyzeSentiment } = require("../services/sentimentService");
const { analyzeCategories, saveReviewCategories } = require("../services/categoryService");

async function saveReviewAnalysis(connection, review, categoryIds, previousCategories) {
    const analysis = analyzeSentiment(review.comment, review.rating);
    let changed = false;

    if (review.sentiment !== analysis.sentiment || review.sentimentSource !== analysis.source) {
        await connection.execute(
            "UPDATE reviews SET sentiment = ?, sentiment_source = ? WHERE id = ?",
            [analysis.sentiment, analysis.source, review.id]
        );
        changed = true;
    }

    const categoriesChanged = await saveReviewCategories(
        connection, review.id, analyzeCategories(analysis), categoryIds, previousCategories
    );
    return changed || categoriesChanged;
}

async function analyzeDemoReviews() {
    const connection = await pool.getConnection();
    const filter = getReviewFilter({});

    try {
        await connection.beginTransaction();
        // ขอบเขตเดียวกับ API ของ Demo Mode และล็อกรีวิวก่อนคำนวณผลใหม่
        const [reviews] = await connection.execute(`
            SELECT r.id, r.comment, r.rating, r.sentiment, r.sentiment_source AS sentimentSource
            ${reviewSource}
            ${filter.sql}
            ORDER BY r.id FOR UPDATE
        `, filter.values);
        const [categories] = await connection.execute("SELECT id, category_name AS name FROM categories");
        const categoryIds = new Map(categories.map(({ id, name }) => [name, id]));
        const [previousRows] = await connection.execute(`
            SELECT rc.id, rc.review_id AS reviewId, rc.category_id AS categoryId, rc.sentiment
            ${reviewSource}
            JOIN review_categories AS rc ON rc.review_id = r.id
            ${filter.sql}
        `, filter.values);
        const previousCategories = new Map(reviews.map(({ id }) => [id, []]));
        for (const row of previousRows) {
            previousCategories.get(row.reviewId).push(row);
        }

        let updatedReviews = 0;
        for (const review of reviews) {
            const changed = await saveReviewAnalysis(
                connection, review, categoryIds, previousCategories.get(review.id)
            );
            if (changed) {
                updatedReviews += 1;
            }
        }

        await connection.commit();
        return { analyzedReviews: reviews.length, updatedReviews };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function main() {
    try {
        if ((process.env.USE_MOCK_DATA ?? "true") !== "true") {
            throw new Error("Demo analysis requires USE_MOCK_DATA=true.");
        }

        const result = await analyzeDemoReviews();
        console.log(JSON.stringify(result));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
