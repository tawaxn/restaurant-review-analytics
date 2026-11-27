const express = require("express");
const { pool } = require("../config/db");
const { getReviewFilter, loadReviews, reviewSource } = require("../utils/reviewQuery");
const { getPage, getPositiveInteger, getQueryString, httpError } = require("../utils/validation");

const router = express.Router();
const reviewsPerPage = 10;

router.get("/", async (req, res) => {
    const filter = getReviewFilter(req.query);
    const page = getPage(req.query);
    const sort = getQueryString(req.query, "sort") || "newest";
    if (sort !== "newest" && sort !== "oldest") {
        throw httpError(400, "sort must be newest or oldest.");
    }

    // นับจำนวนจากตัวกรองเดียวกับรายการในหน้า
    const offset = (page - 1) * reviewsPerPage;
    const [result, data] = await Promise.all([
        pool.execute(`SELECT COUNT(*) AS total ${reviewSource} ${filter.sql}`, filter.values),
        loadReviews(filter, reviewsPerPage, offset, sort === "oldest")
    ]);
    const [rows] = result;
    const total = Number(rows[0].total);

    res.json({
        demoMode: true,
        data,
        pagination: { page, pageSize: reviewsPerPage, total, totalPages: Math.ceil(total / reviewsPerPage) }
    });
});

router.get("/:id", async (req, res) => {
    const id = getPositiveInteger(req.params.id, "id");
    const filter = getReviewFilter({});
    filter.sql += " AND r.id = ?";
    filter.values.push(id);

    const [review] = await loadReviews(filter, 1);
    if (!review) {
        throw httpError(404, "Review not found.");
    }
    res.json({ data: review });
});

module.exports = router;
