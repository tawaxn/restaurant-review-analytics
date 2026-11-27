const express = require("express");
const { pool } = require("../config/db");
const {
    getCurrentMonthBounds, getReviewFilter, loadReviews, reviewSource, sentiments
} = require("../utils/reviewQuery");

const router = express.Router();

router.get("/overview", async (req, res) => {
    const filter = getReviewFilter(req.query);
    const monthBounds = getCurrentMonthBounds();
    const [statistics, recentReviews] = await Promise.all([
        pool.execute(`
            SELECT COUNT(*) AS totalReviews, ROUND(AVG(r.rating), 1) AS averageRating,
                   COUNT(CASE WHEN r.review_date >= ? AND r.review_date < ? THEN 1 END) AS newReviews,
                   COUNT(CASE WHEN r.sentiment = 'Positive' THEN 1 END) AS positiveCount,
                   (SELECT MAX(finished_at) FROM sync_logs WHERE status = 'Success') AS lastSync
            ${reviewSource}
            ${filter.sql}
        `, [...monthBounds, ...filter.values]),
        loadReviews(filter, 5)
    ]);
    const [rows] = statistics;
    const summary = rows[0];
    const positiveCount = Number(summary.positiveCount);
    const totalReviews = Number(summary.totalReviews);

    res.json({
        demoMode: true,
        data: {
            totalReviews,
            averageRating: summary.averageRating === null ? null : Number(summary.averageRating),
            newReviews: Number(summary.newReviews),
            positiveReviewsPercentage: totalReviews ? Number((100 * positiveCount / totalReviews).toFixed(1)) : null,
            recentReviews,
            lastSync: summary.lastSync
        }
    });
});

router.get("/trends", async (req, res) => {
    const filter = getReviewFilter(req.query);
    const [rows] = await pool.execute(`
        SELECT DATE_FORMAT(DATE_ADD(r.review_date, INTERVAL 7 HOUR), '%Y-%m') AS month,
               COUNT(*) AS count
        ${reviewSource}
        ${filter.sql}
        GROUP BY month
        ORDER BY month
    `, filter.values);

    res.json({ data: rows });
});

router.get("/ratings", async (req, res) => {
    const filter = getReviewFilter(req.query);
    const [rows] = await pool.execute(`
        SELECT r.rating, COUNT(*) AS count
        ${reviewSource}
        ${filter.sql}
        GROUP BY r.rating
    `, filter.values);
    const counts = new Map(rows.map(row => [row.rating, row.count]));
    const data = [1, 2, 3, 4, 5].map(rating => ({ rating, count: counts.get(rating) ?? 0 }));

    res.json({ data });
});

router.get("/sentiment", async (req, res) => {
    const filter = getReviewFilter(req.query);
    const [rows] = await pool.execute(`
        SELECT r.sentiment, COUNT(*) AS count
        ${reviewSource}
        ${filter.sql}
        GROUP BY r.sentiment
    `, filter.values);
    const counts = new Map(rows.map(row => [row.sentiment, row.count]));
    const data = sentiments.map(sentiment => ({ sentiment, count: counts.get(sentiment) ?? 0 }));

    res.json({ data });
});

router.get("/categories", async (req, res) => {
    const filter = getReviewFilter(req.query);

    // เก็บหมวดทั้งแปดไว้ในผลลัพธ์แม้บางหมวดไม่มีรีวิวตรงตัวกรอง
    const [rows] = await pool.execute(`
        SELECT c.category_name AS category, COUNT(filtered.review_id) AS count
        FROM categories AS c
        LEFT JOIN (
            SELECT rc.category_id, rc.review_id
            ${reviewSource}
            JOIN review_categories AS rc ON rc.review_id = r.id
            ${filter.sql}
        ) AS filtered ON filtered.category_id = c.id
        GROUP BY c.id, c.category_name
        ORDER BY c.id
    `, filter.values);

    res.json({ data: rows });
});

module.exports = router;
