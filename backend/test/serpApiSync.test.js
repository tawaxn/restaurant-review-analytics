const assert = require("node:assert/strict");
const { test } = require("node:test");

process.env.ENABLE_SERPAPI_PREVIEW = "true";
process.env.SERPAPI_ALLOW_BULK_ANALYSIS = "true";
process.env.SERPAPI_ALLOW_STORAGE = "true";
process.env.SERPAPI_ADMIN_PASSWORD = "test-only-admin-password";
process.env.SERPAPI_API_KEY = "test-only-key";
process.env.SESSION_SECRET = "test-only-secret-with-at-least-32-bytes";
process.env.SERPAPI_LOCATIONS = JSON.stringify([
    { id: "history", title: "Needs history", dataId: "0x1:0x2" },
    { id: "existing", title: "Already synced", dataId: "0x1:0x3" }
]);

const storage = require("../services/serpApiReviewStorage");

test("automation needs approval, resumes initial pagination from storage, and syncs changes without dropping existing reviews", async context => {
    const stored = new Map([["existing", { summary: { status: "complete", finishedAt: "2024-01-01T00:00:00Z" }, reviews: [] }]]);
    const checkpoints = new Map();
    const runs = new Map();
    let settings = null;
    let locked = false;
    context.mock.method(storage, "withSyncLock", async action => {
        assert.equal(locked, false);
        locked = true;
        try { return await action(); }
        finally { locked = false; }
    });
    context.mock.method(storage, "getSyncSettings", async () => settings);
    context.mock.method(storage, "markInterruptedRuns", async () => {});
    context.mock.method(storage, "getBranchSyncState", async id => structuredClone({
        checkpoint: checkpoints.get(id) ?? null, summary: stored.get(id)?.summary ?? null
    }));
    context.mock.method(storage, "loadReviewSet", async id => structuredClone(stored.get(id) ?? null));
    context.mock.method(storage, "saveBranchCheckpoint", async (id, checkpoint) => checkpoints.set(id, structuredClone(checkpoint)));
    context.mock.method(storage, "saveSyncRun", async run => runs.set(run.id, structuredClone(run)));
    context.mock.method(storage, "saveReviewSet", async (id, summary, reviews, { checkpoint } = {}) => {
        const previous = stored.get(id);
        const next = new Map(previous?.reviews.map(review => [review.id, review]));
        for (const review of reviews) next.set(review.id, review);
        stored.set(id, structuredClone({ summary: summary ?? previous.summary, reviews: [...next.values()] }));
        if (checkpoint) checkpoints.set(id, structuredClone(checkpoint));
    });

    const requests = [];
    let hourlyRemaining = 1;
    let update = false;
    let failOnce = false;
    let accounts = 0;
    const originalDate = "2024-01-01T00:00:00Z";
    const editedDate = new Date().toISOString();
    const review = (id, comment, date = originalDate) => ({ review_id: id, snippet: comment, rating: 5, iso_date: date, iso_date_of_last_edit: date });
    context.mock.method(global, "fetch", async url => {
        assert.equal(url.hostname, "serpapi.com");
        if (url.pathname === "/account.json") {
            accounts += 1;
            return Response.json({ total_searches_left: 100, account_rate_limit_per_hour: 100, this_hour_searches: 100 - hourlyRemaining });
        }
        const branch = url.searchParams.get("data_id");
        const token = url.searchParams.get("next_page_token");
        requests.push([branch, token]);
        if (failOnce && token) {
            failOnce = false;
            return Response.json({ error: "Unable to get results for this search" }, { status: 400 });
        }
        const initialPage = branch === "0x1:0x2" && !token;
        const pagination = update ? initialPage && "boundary" : initialPage && "older";
        const reviews = branch === "0x1:0x3" ? [] : update
            ? (token ? [review("old", "Historical review")] : [review("first", "Edited review", editedDate), review("new", "New review", editedDate)])
            : (token ? [review("old", "Historical review")] : [review("first", "First review")]);
        return Response.json({ search_metadata: { status: "Success" }, reviews,
            place_info: !token ? { reviews: branch === "0x1:0x3" ? 0 : (update ? 3 : 2), rating: 5 } : undefined,
            serpapi_pagination: pagination ? { next_page_token: pagination } : undefined });
    });

    const syncFile = require.resolve("../services/serpApiSync");
    const { runAutomaticSync } = require(syncFile);
    await runAutomaticSync("startup");
    assert.equal(accounts, 0);

    settings = { enabled: true, initialLimit: 3, dailyLimit: 3 };
    await runAutomaticSync("startup");
    assert.deepEqual(requests, [["0x1:0x2", null]]);
    assert.equal(checkpoints.get("history").initialRequests, 1);
    assert.equal(checkpoints.get("history").cursor.token, "older");
    assert.equal([...runs.values()].at(-1).status, "partial");

    delete require.cache[syncFile];
    const restarted = require(syncFile);
    failOnce = true;
    await restarted.runAutomaticSync("startup");
    assert.equal(checkpoints.get("history").cursor.token, "older");
    assert.equal(checkpoints.get("history").cursor.blocked, undefined);
    assert.equal(checkpoints.get("history").initialRequests, 2);
    await restarted.runAutomaticSync("startup");
    assert.deepEqual(requests, [["0x1:0x2", null], ["0x1:0x2", "older"], ["0x1:0x2", "older"]]);
    assert.equal(checkpoints.get("history").initialDone, true);
    assert.equal(stored.get("history").reviews.length, 2);
    const quotaChecks = accounts;
    await restarted.runAutomaticSync("startup");
    assert.equal(accounts, quotaChecks);

    hourlyRemaining = 10;
    update = true;
    await restarted.runAutomaticSync("scheduled");
    const latest = stored.get("history");
    assert.equal(latest.reviews.length, 3);
    assert.deepEqual(latest.reviews.map(review => review.comment), ["Edited review", "Historical review", "New review"]);
    assert.equal(latest.reviews[0].createTime, originalDate);
    assert.equal(latest.summary.insertedCount, 1);
    assert.equal(latest.summary.updatedCount, 1);
    assert.deepEqual(requests.slice(3), [["0x1:0x2", null], ["0x1:0x2", "boundary"], ["0x1:0x3", null]]);

    settings.enabled = false;
    const { serpApiConfig } = require("../config/serpApi");
    const result = await restarted.startManualSync(serpApiConfig.locations.get("history"));
    assert.equal(result.mode, "manual");
    assert.equal(result.status, "running");
    await assert.rejects(restarted.startManualSync(serpApiConfig.locations.get("existing")), { status: 409 });
    for (let attempt = 0; locked && attempt < 50; attempt += 1) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(runs.get(result.id).status, "complete");
});
