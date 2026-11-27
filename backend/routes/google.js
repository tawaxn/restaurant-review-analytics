const express = require("express");
const { pool, demoRestaurantName } = require("../config/db");
const { syncReviews } = require("../services/syncService");
const { getNextScheduledSync } = require("../jobs/syncReviews");
const { getReviewFilter, reviewSource } = require("../utils/reviewQuery");
const { getPage } = require("../utils/validation");

const router = express.Router();
const runsPerPage = 20;

router.get("/status", async (req, res) => {
    const filter = getReviewFilter({});
    const [rows] = await pool.execute(`
        SELECT MAX(CASE WHEN status = 'Success' THEN finished_at END) AS lastSync,
               (SELECT COUNT(*) ${reviewSource} ${filter.sql}
                AND r.google_updated_at IS NOT NULL) AS totalSyncedReviews,
               (SELECT status FROM sync_logs ORDER BY started_at DESC, id DESC LIMIT 1) AS latestStatus
        FROM sync_logs
    `, filter.values);
    const status = rows[0];

    res.json({
        data: {
            demoMode: true,
            restaurantName: demoRestaurantName,
            connected: false,
            canConnect: false,
            canSync: true,
            lastSync: status.lastSync,
            nextScheduledSync: getNextScheduledSync(),
            syncStatus: status.latestStatus ?? "Idle",
            totalSyncedReviews: Number(status.totalSyncedReviews)
        }
    });
});

router.get("/history", async (req, res) => {
    const page = getPage(req.query);
    const [result, entries] = await Promise.all([
        pool.execute("SELECT COUNT(*) AS total FROM sync_logs"),
        pool.execute(`
            SELECT id, sync_type AS syncType, status, total_fetched AS totalFetched,
                   inserted_count AS insertedCount, updated_count AS updatedCount,
                   error_message AS errorMessage, started_at AS startedAt, finished_at AS finishedAt
            FROM sync_logs
            ORDER BY started_at DESC, id DESC
            LIMIT ? OFFSET ?
        `, [runsPerPage, (page - 1) * runsPerPage])
    ]);
    const [rows] = result;
    const [data] = entries;
    const total = Number(rows[0].total);

    res.json({
        data,
        pagination: { page, pageSize: runsPerPage, total, totalPages: Math.ceil(total / runsPerPage) }
    });
});

router.post("/sync", async (req, res) => {
    const data = await syncReviews();
    res.json({ data });
});

module.exports = router;
