const { createHash, randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { serpApiConfig } = require("../config/serpApi");
const { httpError } = require("../utils/validation");
const { listSerpApiReviews, getSerpApiAllowance, reviewsPerRequest } = require("./serpApiService");
const { summarizeReviews } = require("./reviewPageStatistics");
const {
    loadReviewSet, saveReviewSet, withSyncLock, getBranchSyncState, saveSyncRun, markInterruptedRuns
} = require("./serpApiReviewStorage");

const plans = new Map();
const jobs = new Map();
const reviewSets = new Map();
const planLifetimeMs = 5 * 60 * 1000;
const maxRetryDelayMs = 30000;
let preparing = false;
let activeJob = null;

function ensureIdle() {
    if (preparing || activeJob) throw httpError(409, "Another SerpApi operation is running. Try again when it finishes.");
}

function availableRequests(allowance) {
    return Math.min(allowance.remainingSearches, allowance.hourlyRemaining);
}

async function prepareFetch(location, sessionId, pageSize = reviewsPerRequest) {
    if (pageSize !== 30 && pageSize !== reviewsPerRequest) throw httpError(400, "Choose 30 or 60 reviews per page.");
    ensureIdle();
    preparing = true;
    plans.delete(location.id);
    try {
        const allowance = await getSerpApiAllowance();
        if (!availableRequests(allowance)) throw httpError(429, "No SerpApi searches are available in the current quota or hour.");

        // เก็บหน้าแรกไว้ใช้ในรอบที่ผู้ดูแลยืนยัน โดยไม่เรียกหน้าซ้ำ
        const firstPage = await listSerpApiReviews(location, "", pageSize);
        const firstCount = new Set(firstPage.reviews.map(review => review.id)).size;
        const total = firstPage.totalReviewCount;
        const hasMore = Boolean(firstPage.nextPageToken);
        const estimatedRequests = !hasMore ? 1 : total === null ? null
            : 1 + Math.max(1, Math.ceil((total - firstCount) / pageSize));
        const maxRequests = hasMore ? Math.min(serpApiConfig.bulkRequestLimit, availableRequests(allowance)) : 1;
        const plan = {
            id: randomUUID(),
            pageSize,
            totalReviewCount: total,
            firstPageReviewCount: firstCount,
            requestsMade: 1,
            estimatedRequests,
            maxRequests,
            remainingSearches: Math.max(0, allowance.remainingSearches - 1),
            hourlyRemaining: Math.max(0, allowance.hourlyRemaining - 1),
            expiresAt: Date.now() + planLifetimeMs
        };
        const entry = { plan, firstPage, sessionId };
        plans.set(location.id, entry);
        setTimeout(() => {
            if (plans.get(location.id) === entry) plans.delete(location.id);
        }, planLifetimeMs).unref();
        return plan;
    } finally {
        preparing = false;
    }
}

function reviewActivityTime(review) {
    return Math.max(Date.parse(review?.createTime) || 0, Date.parse(review?.updateTime) || 0);
}

function mergeStoredReview(previous, incoming) {
    if (!previous) return incoming;
    const previousEdit = reviewActivityTime(previous);
    const incomingEdit = reviewActivityTime(incoming);
    const review = previousEdit > incomingEdit ? previous : incoming;
    const previousReplyTime = Date.parse(previous.reviewReply?.updateTime) || 0;
    const incomingReplyTime = Date.parse(incoming.reviewReply?.updateTime) || 0;
    // รักษาวันลงรีวิวครั้งแรกไว้สำหรับกราฟ แม้ API เปลี่ยน iso_date เมื่อมีการแก้ไข
    return { ...review, createTime: previous.createTime ?? incoming.createTime,
        reviewReply: previousReplyTime > incomingReplyTime ? previous.reviewReply : incoming.reviewReply };
}

function addReviews(job, uniqueReviews, page) {
    job.pagesFetched += 1;
    job.receivedReviewCount += page.receivedReviewCount;
    for (const review of page.reviews) {
        const previous = uniqueReviews.get(review.id);
        uniqueReviews.set(review.id, mergeStoredReview(previous, review));
    }
    job.fetchedReviewCount = uniqueReviews.size;
}

async function fetchNextPage(location, token, job, beforeRequest) {
    for (let attempt = 0; ; attempt += 1) {
        job.requestsMade += 1;
        await beforeRequest?.();
        try {
            return await listSerpApiReviews(location, token, job.pageSize);
        } catch (error) {
            const waitMs = error.retryAfterMs ?? 1000 * (2 ** attempt);
            const canRetry = error.code === "temporary" || (error.code === "rate_limit" && error.retryAfterMs !== null);
            if (!canRetry || attempt >= 2 || job.requestsMade >= job.maxRequests
                || !Number.isFinite(waitMs) || waitMs > maxRetryDelayMs) throw error;
            job.message = "Waiting to retry a SerpApi request.";
            await delay(waitMs);
            job.message = null;
        }
    }
}

async function walkReviewPages(location, { job, firstPage, token = "", visited = [], beforeRequest, onPage, stopAt }) {
    const seen = new Set(visited);
    let page = firstPage;
    while (true) {
        if (!page) {
            if (job.requestsMade >= job.maxRequests) {
                return { reason: "The approved request limit or available SerpApi allowance was reached." };
            }
            try {
                page = await fetchNextPage(location, token, job, beforeRequest);
            } catch (error) {
                if (!error.status) throw error;
                job.failedRequest = job.requestsMade;
                job.providerHttpStatus = error.providerHttpStatus ?? null;
                job.providerSearchId = error.providerSearchId ?? null;
                return { reason: error.message, providerCode: error.code };
            }
        }

        const tokenKey = value => createHash("sha256").update(value).digest("hex");
        if (token) seen.add(tokenKey(token));
        const next = page.nextPageToken;
        const stop = stopAt?.(page);
        const invalid = !stop && (page.invalidNextPageToken || (next && seen.has(tokenKey(next))));
        await onPage(page, { next: invalid || stop ? null : next, visited: [...seen], invalid });
        if (invalid) return { reason: "SerpApi returned an invalid or repeated pagination token.", invalid: true };
        if (stop) return { stopped: true };
        if (!next) return { exhausted: true };
        token = next;
        page = null;
    }
}

async function runExclusiveSync(action) {
    ensureIdle();
    preparing = true;
    try {
        return await withSyncLock(action);
    } finally {
        preparing = false;
    }
}

function buildReviewSet(summary, reviews) {
    return { summary, reviews, charts: summarizeReviews(reviews) };
}

async function collectReviews(location, firstPage, job) {
    const uniqueReviews = new Map();
    const walk = await walkReviewPages(location, { job, firstPage, onPage: async page => {
        addReviews(job, uniqueReviews, page);
        if (serpApiConfig.allowStorage) await saveSyncRun(job);
    } });
    let reason = walk.reason;

    if (!reason && job.totalReviewCount !== null && job.fetchedReviewCount < job.totalReviewCount) {
        reason = "SerpApi ended pagination before the fetched review count reached the reported total.";
    }
    const status = reason ? (uniqueReviews.size ? "partial" : "failed") : "complete";
    const finishedAt = new Date().toISOString();
    const summary = { ...job, status, message: reason ?? null, finishedAt, lastSyncAt: finishedAt, allPagesProcessed: Boolean(walk.exhausted) };
    if (status !== "failed") {
        const reviews = [...uniqueReviews.values()];
        if (serpApiConfig.allowStorage) {
            job.message = "Saving reviews to MariaDB.";
            const stored = await loadReviewSet(location.id);
            const existing = new Map(stored?.reviews.map(review => [review.id, review]));
            const checkpoint = walk.exhausted ? { initialDone: true, deltaSince: job.startedAt } : undefined;
            await saveReviewSet(location.id, summary, reviews.map(review => mergeStoredReview(existing.get(review.id), review)), { checkpoint });
        } else {
            reviewSets.set(location.id, buildReviewSet(summary, reviews));
        }
    }
    Object.assign(job, summary);
}

async function startFetch(location, sessionId, planId, approvedRequests) {
    ensureIdle();
    const entry = plans.get(location.id);
    if (!entry || entry.plan.id !== planId || entry.sessionId !== sessionId || entry.plan.expiresAt <= Date.now()) {
        throw httpError(409, "Get a new estimate for this branch before starting the fetch.");
    }
    if (!Number.isSafeInteger(approvedRequests) || approvedRequests < 1 || approvedRequests > entry.plan.maxRequests) {
        throw httpError(400, "Approve a request limit within the estimate's available allowance.");
    }
    preparing = true;
    try {
        if (serpApiConfig.allowStorage) {
            await getBranchSyncState(location.id).catch(() => {
                throw httpError(503, "MariaDB review storage is unavailable. Check the database and SerpApi migration.");
            });
        }
        const { plan, firstPage } = entry;
        const allowance = approvedRequests > 1 ? await getSerpApiAllowance() : null;
        if (plan.expiresAt <= Date.now()) throw httpError(409, "The estimate expired. Get a new estimate before starting.");
        const maxRequests = allowance ? Math.min(approvedRequests, 1 + availableRequests(allowance)) : 1;
        const job = {
            id: randomUUID(),
            branchId: location.id,
            mode: "backfill",
            pageSize: plan.pageSize,
            startedAt: new Date().toISOString(),
            status: "running",
            totalReviewCount: plan.totalReviewCount,
            averageRating: firstPage.averageRating,
            requestsMade: 1,
            maxRequests,
            pagesFetched: 0,
            receivedReviewCount: 0,
            fetchedReviewCount: 0,
            message: null,
            finishedAt: null
        };
        plans.delete(location.id);
        jobs.set(location.id, job);
        activeJob = job;
        const initial = { ...job };
        const recordFailure = () => {
            Object.assign(job, {
                status: "failed",
                message: "The fetched review set could not be published. Check the backend and storage settings.",
                finishedAt: new Date().toISOString()
            });
        };
        const work = serpApiConfig.allowStorage ? withSyncLock(async () => {
            await markInterruptedRuns();
            await saveSyncRun(job);
            try {
                await collectReviews(location, firstPage, job);
            } catch {
                recordFailure();
            }
            await saveSyncRun(job);
        }) : collectReviews(location, firstPage, job);
        void work.catch(recordFailure).finally(() => {
            activeJob = null;
        });
        return initial;
    } finally {
        preparing = false;
    }
}

async function getReviewSet(branchId) {
    if (!serpApiConfig.allowStorage) return reviewSets.get(branchId) ?? null;

    const stored = await loadReviewSet(branchId).catch(() => {
        throw httpError(503, "MariaDB review storage is unavailable. Check the database and SerpApi migration.");
    });
    if (!stored) return null;
    return buildReviewSet({ ...stored.summary, storedReviewCount: stored.reviews.length }, stored.reviews);
}

function getFetchStatus(branchId) {
    return jobs.get(branchId) ?? null;
}

module.exports = {
    prepareFetch, startFetch, getFetchStatus, getReviewSet, runExclusiveSync,
    walkReviewPages, mergeStoredReview, reviewActivityTime
};
