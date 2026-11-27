const { createHash, timingSafeEqual } = require("node:crypto");
const express = require("express");
const { serpApiConfig, serpApiCookieName, serpApiCookiePath } = require("../config/serpApi");
const { listSerpApiReviews } = require("../services/serpApiService");
const { summarizeReviews } = require("../services/reviewPageStatistics");
const { prepareFetch, startFetch, getFetchStatus, getReviewSet } = require("../services/serpApiBulkReviews");
const { getSyncSettings, saveSyncSettings, listStoredBranches, loadStoredReviewSets, getLatestSyncRun } = require("../services/serpApiReviewStorage");
const { readReviewFilters, listReviewsFromSets } = require("../services/serpApiReviewListing");
const { startManualSync } = require("../services/serpApiSync");
const { getNextSerpApiSync, kickSerpApiSync, syncTimezone } = require("../jobs/serpApiSyncSchedule");
const { getPage, httpError } = require("../utils/validation");

const router = express.Router();

function requireConfigured() {
    if (!serpApiConfig) {
        throw httpError(503, "SerpApi preview is not configured.");
    }
}

function requireAdmin(req, res, next) {
    requireConfigured();
    if (!req.session?.serpApiAdmin) {
        throw httpError(401, "Unlock the SerpApi preview from Settings.");
    }
    next();
}

function changeSession(req, action) {
    return new Promise((resolve, reject) => {
        req.session[action](error => error ? reject(error) : resolve());
    });
}

function requireFrontend(req, res, next) {
    const frontendOrigin = new URL(process.env.FRONTEND_URL ?? "http://localhost:5173").origin;
    if (req.get("Origin") !== frontendOrigin) {
        throw httpError(403, "Change SerpApi access from the Settings page.");
    }
    next();
}

function requireLocation(req, res, next) {
    req.serpApiLocation = serpApiConfig.locations.get(req.params.id);
    if (!req.serpApiLocation) throw httpError(404, "This location is outside the configured branches.");
    next();
}

function requireBulkAnalysis(req, res, next) {
    if (!serpApiConfig.allowBulkAnalysis) throw httpError(403, "Bulk fetching and analysis have not been authorized.");
    next();
}

function requireStorage(req, res, next) {
    if (!serpApiConfig.allowStorage) throw httpError(403, "Live review storage has not been authorized.");
    next();
}

function requireReader(req, res, next) {
    requireConfigured();
    // หน้าอ่านข้อมูลจากฐานไม่ต้องปลดล็อกส่วนผู้ดูแลเมื่ออนุญาตให้แสดงข้อมูลจริงแล้ว
    if (serpApiConfig.allowStorage) return next();
    return requireAdmin(req, res, next);
}

function storageError() {
    return httpError(503, "MariaDB review storage is unavailable. Check the database and SerpApi migration.");
}

router.use((req, res, next) => {
    res.set({ "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" });
    next();
});

function getAccessStatus(req) {
    const unlocked = Boolean(req.session?.serpApiAdmin);
    return {
        configured: Boolean(serpApiConfig),
        unlocked,
        bulkAnalysisAllowed: unlocked && Boolean(serpApiConfig?.allowBulkAnalysis),
        storageAllowed: unlocked && Boolean(serpApiConfig?.allowStorage)
    };
}

router.get("/status", (req, res) => {
    res.json({ data: getAccessStatus(req) });
});

router.post("/session", requireFrontend, async (req, res) => {
    requireConfigured();
    const password = req.body?.password;
    if (typeof password !== "string" || password.length > 256) {
        throw httpError(400, "Enter the preview password.");
    }

    const candidate = createHash("sha256").update(password).digest();
    const expected = createHash("sha256").update(serpApiConfig.adminPassword).digest();
    if (!timingSafeEqual(candidate, expected)) {
        throw httpError(401, "The preview password is incorrect.");
    }

    // สร้าง session ID ใหม่เมื่อผ่านการตรวจรหัส และเก็บ API key ฝั่ง Backend เท่านั้น
    await changeSession(req, "regenerate");
    req.session.serpApiAdmin = true;
    await changeSession(req, "save");
    res.json({ data: getAccessStatus(req) });
});

router.delete("/session", requireFrontend, requireAdmin, async (req, res) => {
    await changeSession(req, "destroy");
    res.clearCookie(serpApiCookieName, { path: serpApiCookiePath, httpOnly: true, sameSite: "strict" });
    res.json({ data: { unlocked: false } });
});

router.get("/locations", requireReader, async (req, res) => {
    const stored = serpApiConfig.allowStorage ? await listStoredBranches().catch(() => { throw storageError(); }) : new Set();
    const data = [...serpApiConfig.locations.values()].map(({ id, title }) => ({ id, title, hasStoredData: stored.has(id) }));
    res.json({ data });
});

router.get("/reviews", requireReader, async (req, res) => {
    const { locations, allowStorage, allowBulkAnalysis } = serpApiConfig;
    const filters = readReviewFilters(req.query, locations);
    let sets = new Map();
    if (allowStorage) {
        sets = await loadStoredReviewSets(filters.branchIds).catch(() => { throw storageError(); });
    } else if (allowBulkAnalysis) {
        for (const branchId of filters.branchIds) {
            const set = await getReviewSet(branchId);
            if (set) sets.set(branchId, set);
        }
    }
    res.json({ data: listReviewsFromSets(sets, locations, filters) });
});

router.get("/locations/:id/reviews", requireAdmin, requireLocation, async (req, res) => {
    const pageToken = req.query.pageToken ?? "";
    if (typeof pageToken !== "string" || pageToken.length > 4096) {
        throw httpError(400, "Provide one valid pageToken.");
    }
    if (pageToken) throw httpError(400, "Start a review fetch in Settings to load additional pages.");
    // หน้า preview เดิมอ่านได้หนึ่งหน้า ส่วน token ใช้ภายในงานที่ยืนยันเพดานแล้ว
    const { nextPageToken, invalidNextPageToken, ...data } = await listSerpApiReviews(req.serpApiLocation);
    try {
        await changeSession(req, "reload");
    } catch {
        throw httpError(401, "Unlock the SerpApi preview from Settings.");
    }
    if (req.query.includeCharts === "1") {
        data.charts = summarizeReviews(data.reviews);
    }
    res.json({ data });
});

router.post("/locations/:id/fetch-plan", requireFrontend, requireAdmin, requireLocation, requireBulkAnalysis, async (req, res) => {
    const data = await prepareFetch(req.serpApiLocation, req.sessionID, req.body?.pageSize);
    res.json({ data });
});

router.post("/locations/:id/fetch-job", requireFrontend, requireAdmin, requireLocation, requireBulkAnalysis, async (req, res) => {
    const data = await startFetch(req.serpApiLocation, req.sessionID, req.body?.planId, req.body?.approvedRequests);
    res.status(202).json({ data });
});

router.get("/locations/:id/fetch-job", requireAdmin, requireLocation, requireBulkAnalysis, async (req, res) => {
    const { id } = req.serpApiLocation;
    const saved = serpApiConfig.allowStorage ? await getLatestSyncRun(id).catch(() => { throw storageError(); }) : null;
    const data = saved ?? getFetchStatus(id) ?? (await getReviewSet(id))?.summary ?? null;
    res.json({ data });
});

router.get("/locations/:id/review-set", requireReader, requireLocation, async (req, res) => {
    const page = getPage(req.query);
    const { id } = req.serpApiLocation;
    const latestRun = serpApiConfig.allowStorage ? await getLatestSyncRun(id).catch(() => { throw storageError(); }) : getFetchStatus(id);
    const fetchStatus = latestRun ? { status: latestRun.status } : null;
    const snapshot = serpApiConfig.allowBulkAnalysis ? await getReviewSet(id) : null;
    if (!snapshot) {
        const waiting = !latestRun && serpApiConfig.allowStorage
            && (await getSyncSettings().catch(() => { throw storageError(); }))?.enabled;
        return res.json({ data: { summary: null, fetchStatus, waiting, usesDatabase: serpApiConfig.allowStorage, reviews: [] } });
    }

    // แบ่งหน้าในข้อมูลที่ดึงมาแล้ว โดยไม่เรียก SerpApi และใช้ชุดเต็มคำนวณกราฟ
    const includeCharts = req.query.includeCharts === "1";
    const pageSize = includeCharts ? 5 : 25;
    const totalPages = Math.max(1, Math.ceil(snapshot.reviews.length / pageSize));
    const pageNumber = Math.min(page, totalPages);
    const offset = (pageNumber - 1) * pageSize;
    const { providerSearchId, providerHttpStatus, failedRequest, ...summary } = snapshot.summary;
    const data = {
        summary,
        fetchStatus,
        reviews: snapshot.reviews.slice(offset, offset + pageSize),
        page: pageNumber,
        totalPages
    };
    if (includeCharts) data.charts = snapshot.charts;
    res.json({ data });
});

function describeSchedule(settings) {
    return { settings, timezone: syncTimezone, maxRequestLimit: serpApiConfig.bulkRequestLimit,
        branchCount: serpApiConfig.locations.size, nextSyncAt: settings?.enabled ? getNextSerpApiSync() : null };
}

router.get("/sync-settings", requireAdmin, requireStorage, async (req, res) => {
    const settings = await getSyncSettings().catch(() => { throw storageError(); });
    res.json({ data: describeSchedule(settings) });
});

router.put("/sync-settings", requireFrontend, requireAdmin, requireStorage, async (req, res) => {
    const { enabled, initialLimit, dailyLimit, confirmed } = req.body ?? {};
    const max = serpApiConfig.bulkRequestLimit;
    const validLimit = value => Number.isSafeInteger(value) && value >= 1 && value <= max;
    const previous = await getSyncSettings().catch(() => { throw storageError(); });
    if (enabled === false && previous) {
        const settings = await saveSyncSettings({ ...previous, enabled: false }).catch(() => { throw storageError(); });
        return res.json({ data: describeSchedule(settings) });
    }
    if (enabled !== true || confirmed !== true || !validLimit(initialLimit) || !validLimit(dailyLimit)) {
        throw httpError(400, `Confirm the initial and daily request limits for each branch. Enter limits from 1 to ${max}.`);
    }
    const settings = await saveSyncSettings({ enabled, initialLimit, dailyLimit }).catch(() => { throw storageError(); });
    res.json({ data: describeSchedule(settings) });
    void kickSerpApiSync();
});

router.post("/locations/:id/sync-now", requireFrontend, requireAdmin, requireLocation, requireStorage, async (req, res) => {
    const data = await startManualSync(req.serpApiLocation);
    res.status(202).json({ data });
});

module.exports = router;
