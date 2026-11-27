const { pool } = require("../config/db");
const { httpError } = require("../utils/validation");

function parseJson(value) {
    return typeof value === "string" ? JSON.parse(value) : value;
}

async function loadStoredReviewSets(branchIds) {
    if (!branchIds.length) return new Map();
    const [rows] = await pool.execute(`
        SELECT snapshot.branch_id AS branchId, snapshot.summary, review.review_data AS reviewData
        FROM serpapi_review_sets AS snapshot
        LEFT JOIN serpapi_reviews AS review ON review.branch_id = snapshot.branch_id
        WHERE snapshot.branch_id IN (${branchIds.map(() => "?").join(", ")})
    `, branchIds);
    const sets = new Map();
    for (const row of rows) {
        if (!sets.has(row.branchId)) sets.set(row.branchId, { summary: parseJson(row.summary), reviews: [] });
        if (row.reviewData !== null) sets.get(row.branchId).reviews.push(parseJson(row.reviewData));
    }
    return sets;
}

async function loadReviewSet(branchId) {
    const snapshot = (await loadStoredReviewSets([branchId])).get(branchId);
    if (!snapshot) return null;
    snapshot.reviews.sort((a, b) => (Date.parse(b.createTime) || 0) - (Date.parse(a.createTime) || 0)
        || a.id.localeCompare(b.id));
    return snapshot;
}

async function listStoredBranches() {
    const [rows] = await pool.execute("SELECT branch_id AS branchId FROM serpapi_review_sets");
    return new Set(rows.map(row => row.branchId));
}

async function withSyncLock(action) {
    const connection = await pool.getConnection();
    let acquired = false;
    try {
        const [[row]] = await connection.execute("SELECT GET_LOCK(CONCAT('al-saray.serpapi.', MD5(DATABASE())), 0) AS acquired");
        acquired = row.acquired === 1;
        if (!acquired) throw httpError(409, "Another SerpApi operation is running.");
        return await action();
    } finally {
        if (acquired) {
            try {
                await connection.execute("SELECT RELEASE_LOCK(CONCAT('al-saray.serpapi.', MD5(DATABASE())))");
            } catch {
                connection.destroy();
            }
        }
        connection.release();
    }
}

async function getBranchSyncState(branchId) {
    const [[row]] = await pool.execute(`
        SELECT (SELECT checkpoint FROM serpapi_sync_branches WHERE branch_id = ?) AS checkpoint,
               (SELECT summary FROM serpapi_review_sets WHERE branch_id = ?) AS summary
    `, [branchId, branchId]);
    return { checkpoint: parseJson(row.checkpoint), summary: parseJson(row.summary) };
}

async function saveBranchCheckpoint(branchId, checkpoint, connection = pool) {
    await connection.execute(`
        INSERT INTO serpapi_sync_branches (branch_id, checkpoint) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE checkpoint = VALUES(checkpoint)
    `, [branchId, JSON.stringify(checkpoint)]);
}

async function saveReviewSet(branchId, summary, reviews, { checkpoint, runId = summary?.id } = {}) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // เก็บรีวิวและตำแหน่งหน้าถัดไปในธุรกรรมเดียวกันเพื่อดำเนินการต่อได้หลังรีสตาร์ต
        for (let offset = 0; offset < reviews.length; offset += 100) {
            const batch = reviews.slice(offset, offset + 100);
            await connection.execute(`
                INSERT INTO serpapi_reviews (branch_id, review_id, last_seen_run, review_position, review_data)
                VALUES ${batch.map(() => "(?, ?, ?, ?, ?)").join(", ")}
                ON DUPLICATE KEY UPDATE last_seen_run = VALUES(last_seen_run),
                    review_position = VALUES(review_position), review_data = VALUES(review_data)
            `, batch.flatMap((review, index) => [branchId, review.id, runId, offset + index, JSON.stringify(review)]));
        }
        if (summary) {
            await connection.execute(`
                INSERT INTO serpapi_review_sets (branch_id, run_id, summary) VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE run_id = VALUES(run_id), summary = VALUES(summary)
            `, [branchId, summary.id, JSON.stringify(summary)]);
        }
        if (checkpoint) await saveBranchCheckpoint(branchId, checkpoint, connection);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function getSyncSettings() {
    const [[row]] = await pool.execute(`
        SELECT enabled, initial_request_limit AS initialLimit, daily_request_limit AS dailyLimit, approved_at AS approvedAt
        FROM serpapi_sync_settings WHERE id = 1
    `);
    return row ? { ...row, enabled: Boolean(row.enabled) } : null;
}

async function saveSyncSettings({ enabled, initialLimit, dailyLimit }) {
    await pool.execute(`
        INSERT INTO serpapi_sync_settings (id, enabled, initial_request_limit, daily_request_limit, approved_at)
        VALUES (1, ?, ?, ?, UTC_TIMESTAMP(3))
        ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), initial_request_limit = VALUES(initial_request_limit),
            daily_request_limit = VALUES(daily_request_limit), approved_at = VALUES(approved_at)
    `, [enabled, initialLimit, dailyLimit]);
    return getSyncSettings();
}

async function saveSyncRun(run) {
    await pool.execute(`
        INSERT INTO serpapi_sync_runs (id, branch_id, mode, status, started_at, finished_at, summary)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE status = VALUES(status), finished_at = VALUES(finished_at), summary = VALUES(summary)
    `, [run.id, run.branchId, run.mode, run.status, new Date(run.startedAt),
        run.finishedAt ? new Date(run.finishedAt) : null, JSON.stringify(run)]);
}

async function markInterruptedRuns() {
    await pool.execute(`
        UPDATE serpapi_sync_runs SET status = 'failed', finished_at = UTC_TIMESTAMP(3),
            summary = JSON_SET(summary, '$.message', 'Sync was interrupted. Saved progress is available for the next run.')
        WHERE status = 'running'
    `);
}

async function getLatestSyncRun(branchId) {
    const [[row]] = await pool.execute(`
        SELECT summary, status, finished_at AS finishedAt FROM serpapi_sync_runs
        WHERE branch_id = ? ORDER BY started_at DESC, id DESC LIMIT 1
    `, [branchId]);
    return row ? { ...parseJson(row.summary), status: row.status, finishedAt: row.finishedAt } : null;
}

module.exports = {
    loadReviewSet, loadStoredReviewSets, listStoredBranches, saveReviewSet, withSyncLock, getBranchSyncState, saveBranchCheckpoint,
    getSyncSettings, saveSyncSettings, saveSyncRun, markInterruptedRuns, getLatestSyncRun
};
