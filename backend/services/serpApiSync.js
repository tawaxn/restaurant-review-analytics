const { isDeepStrictEqual } = require("node:util");
const { randomUUID } = require("node:crypto");
const { serpApiConfig } = require("../config/serpApi");
const { httpError } = require("../utils/validation");
const { getSerpApiAllowance } = require("./serpApiService");
const { runExclusiveSync, walkReviewPages, mergeStoredReview, reviewActivityTime } = require("./serpApiBulkReviews");
const {
    getBranchSyncState, getSyncSettings, loadReviewSet, markInterruptedRuns,
    saveReviewSet, saveBranchCheckpoint, saveSyncRun
} = require("./serpApiReviewStorage");

const dayMs = 24 * 60 * 60 * 1000;

function resolveCheckpoint({ checkpoint, summary }) {
    if (checkpoint) return checkpoint;
    // รองรับฐานเดิมที่เคยดึงครบแล้วก่อนมีตาราง checkpoint
    const done = summary?.allPagesProcessed === true || summary?.status === "complete";
    return { initialDone: done, deltaSince: done ? summary.startedAt ?? summary.finishedAt : null };
}

async function syncBranch(location, trigger, settings, state, onStart) {
    const initial = !state.initialDone;
    const run = {
        id: randomUUID(), branchId: location.id, mode: initial ? "initial" : trigger,
        status: "running", startedAt: new Date().toISOString(), finishedAt: null,
        requestsMade: 0, maxRequests: 0, pagesFetched: 0, fetchedReviewCount: 0, receivedReviewCount: 0,
        insertedCount: 0, updatedCount: 0, totalReviewCount: null, averageRating: null, message: null
    };
    await saveSyncRun(run);
    onStart?.({ ...run });
    let savedPage = false;
    let done = false;
    let storedCount = 0;
    try {
        const limit = initial ? settings.initialLimit - (state.initialRequests ?? 0) : settings.dailyLimit;
        if (limit <= 0 || state.cursor?.blocked) {
            run.status = "skipped";
            run.message = state.cursor?.blocked
                ? "The historical pagination cursor cannot continue. Use Fetch All Reviews to restart the history scan."
                : "The approved initial request limit has been used. Increase it to continue from the saved page.";
            return;
        }

        const allowance = await getSerpApiAllowance();
        run.maxRequests = Math.min(limit, allowance.remainingSearches, allowance.hourlyRemaining, serpApiConfig.bulkRequestLimit);
        if (!run.maxRequests) {
            run.status = "skipped";
            run.message = "SerpApi has no searches available in the current quota or hour.";
            return;
        }

        const stored = await loadReviewSet(location.id);
        const existing = new Map(stored?.reviews.map(review => [review.id, review]));
        storedCount = existing.size;
        run.totalReviewCount = stored?.summary.totalReviewCount ?? null;
        run.averageRating = stored?.summary.averageRating ?? null;
        const spanStart = state.cursor?.spanStart ?? run.startedAt;
        const cutoff = state.cursor?.cutoff ?? Math.max(0, (Date.parse(state.deltaSince) || 0) - serpApiConfig.editLookbackDays * dayMs);
        const seenReviews = new Set();
        const changedIds = new Set();

        // SerpApi เรียงจากล่าสุด ไม่มีตัวกรองเวลาแก้ไข จึงอ่านซ้ำจนพ้นช่วงตรวจย้อนหลัง
        const stopAt = initial ? undefined : page => page.reviews.length > 0 && cutoff > 0
            && page.reviews.every(review => reviewActivityTime(review) > 0 && reviewActivityTime(review) < cutoff);
        const outcome = await walkReviewPages(location, {
            job: run, token: state.cursor?.token, visited: state.cursor?.visited, stopAt,
            beforeRequest: async () => {
                if (initial) {
                    // นับคำขอที่พยายามก่อนส่งจริง ป้องกันใช้เพดานซ้ำหลังปิด Backend กลางรอบ
                    state.initialRequests = (state.initialRequests ?? 0) + 1;
                    await saveBranchCheckpoint(location.id, state);
                }
                await saveSyncRun(run);
            },
            onPage: async (page, { next, visited, invalid }) => {
                run.pagesFetched += 1;
                run.receivedReviewCount += page.receivedReviewCount;
                run.totalReviewCount = page.totalReviewCount ?? run.totalReviewCount;
                run.averageRating = page.averageRating ?? run.averageRating;
                const changes = new Map();
                for (const review of page.reviews) {
                    seenReviews.add(review.id);
                    const previous = existing.get(review.id);
                    const merged = mergeStoredReview(previous, review);
                    if (isDeepStrictEqual(previous, merged)) continue;
                    existing.set(review.id, merged);
                    changes.set(review.id, merged);
                    if (!changedIds.has(review.id)) {
                        if (previous) run.updatedCount += 1;
                        else run.insertedCount += 1;
                        changedIds.add(review.id);
                    }
                }
                run.fetchedReviewCount = seenReviews.size;
                storedCount = existing.size;

                if (next) {
                    state.cursor = { token: next, visited, spanStart, cutoff };
                } else if (invalid && initial) {
                    state.cursor = { blocked: true, spanStart, cutoff };
                } else {
                    delete state.cursor;
                    if (!invalid) {
                        state.initialDone = true;
                        state.deltaSince = spanStart;
                    }
                }
                let snapshot = null;
                if (!next && !invalid) {
                    const short = initial && run.totalReviewCount !== null && storedCount < run.totalReviewCount;
                    snapshot = { ...run, status: short ? "partial" : "complete", lastSyncAt: new Date().toISOString(),
                        allPagesProcessed: initial, message: short ? "Stored reviews are below the reported branch total." : null };
                } else if (!stored && !savedPage) {
                    snapshot = { id: run.id, status: "partial", lastSyncAt: new Date().toISOString(),
                        totalReviewCount: run.totalReviewCount, averageRating: run.averageRating,
                        message: "First sync is in progress. Saved reviews are already available." };
                }
                await saveReviewSet(location.id, snapshot, [...changes.values()], { checkpoint: state, runId: run.id });
                savedPage = true;
                await saveSyncRun(run);
            }
        });

        if (outcome.providerCode === "invalid_token" && state.cursor?.token) {
            // คงตำแหน่งไว้เมื่อ API ตอบผิดพลาดทั่วไป และหยุดเฉพาะเมื่อยืนยันว่า token ใช้ไม่ได้
            if (initial) state.cursor = { ...state.cursor, blocked: true };
            else delete state.cursor;
            await saveBranchCheckpoint(location.id, state);
        }
        let reason = outcome.reason;
        done = Boolean(outcome.exhausted || outcome.stopped);
        if (!reason && initial && run.totalReviewCount !== null && storedCount < run.totalReviewCount) {
            reason = "SerpApi ended pagination before the stored count reached the reported total.";
        }
        run.status = reason ? (savedPage ? "partial" : "failed") : "complete";
        run.message = reason ?? null;
    } catch (error) {
        run.status = "failed";
        run.message = error.status ? error.message : "The sync could not finish. Check MariaDB and the SerpApi settings.";
    } finally {
        run.finishedAt = new Date().toISOString();
        try {
            if (savedPage) {
                await saveReviewSet(location.id, { ...run, lastSyncAt: run.finishedAt,
                    allPagesProcessed: initial && done, storedReviewCount: storedCount }, []);
            }
        } catch {
            run.status = "failed";
            run.message = "Review changes were saved, but the sync summary could not be updated.";
        }
        await saveSyncRun(run);
    }
}

async function runAutomaticSync(trigger) {
    if (!serpApiConfig?.allowStorage) return;
    await runExclusiveSync(async () => {
        await markInterruptedRuns();
        for (const location of serpApiConfig.locations.values()) {
            const settings = await getSyncSettings();
            if (!settings?.enabled) return;
            const state = resolveCheckpoint(await getBranchSyncState(location.id));
            if (trigger === "startup" && state.initialDone) continue;
            await syncBranch(location, "scheduled", settings, state);
        }
    });
}

function startManualSync(location) {
    return new Promise((resolve, reject) => {
        const work = runExclusiveSync(async () => {
            const settings = await getSyncSettings();
            if (!settings) throw httpError(409, "Approve initial and daily request limits in Settings first.");
            await markInterruptedRuns();
            const state = resolveCheckpoint(await getBranchSyncState(location.id));
            await syncBranch(location, "manual", settings, state, resolve);
        });
        void work.catch(error => {
            if (!error.status) console.error("SerpApi manual sync failed:", error.code ?? error.name);
            reject(error);
        });
    });
}

module.exports = { runAutomaticSync, startManualSync };
