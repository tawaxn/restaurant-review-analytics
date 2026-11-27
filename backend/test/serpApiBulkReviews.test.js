const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");
const express = require("express");
const session = require("express-session");

const origin = "http://localhost:5173";
const password = "test-only-admin-password";
process.env.FRONTEND_URL = origin;
process.env.ENABLE_SERPAPI_PREVIEW = "true";
process.env.SERPAPI_ALLOW_BULK_ANALYSIS = "true";
process.env.SERPAPI_ALLOW_STORAGE = "false";
process.env.SERPAPI_BULK_REQUEST_LIMIT = "100";
process.env.SERPAPI_ADMIN_PASSWORD = password;
process.env.SERPAPI_API_KEY = "test-only-key";
process.env.SESSION_SECRET = "test-only-secret-with-at-least-32-bytes";
process.env.SERPAPI_LOCATIONS = JSON.stringify([
    { id: "branch-a", title: "A", dataId: "0x1:0x2" },
    { id: "branch-b", title: "B", dataId: "0x1:0x3" }
]);

const router = require("../routes/serpApi");
const { serpApiConfig } = require("../config/serpApi");
const localFetch = global.fetch;

function review(id) {
    return { review_id: `review-${id}`, rating: 5, snippet: "Excellent food", iso_date: "2026-11-01T00:00:00Z" };
}

function reviewsBetween(start, end) {
    return Array.from({ length: end - start + 1 }, (_, index) => review(start + index));
}

function reviewPage(reviews, total, nextPageToken) {
    return Response.json({
        search_metadata: { status: "Success" },
        place_info: total === null ? undefined : { reviews: total, rating: 4.5 },
        serpapi_pagination: { next_page_token: nextPageToken },
        reviews
    });
}

async function fixture(context, handleReviewRequest, pageSize = 60) {
    const searchRequests = [];
    context.mock.method(global, "fetch", async url => {
        assert.equal(url.hostname, "serpapi.com");
        if (url.pathname === "/account.json") {
            return Response.json({ total_searches_left: 80, account_rate_limit_per_hour: 60, this_hour_searches: 0 });
        }
        assert.equal(url.searchParams.get("num"), String(pageSize));
        assert.equal(url.searchParams.get("sort_by"), "newestFirst");
        const token = url.searchParams.get("next_page_token");
        searchRequests.push(token);
        return handleReviewRequest(token, searchRequests.length);
    });
    const app = express();
    app.use(express.json());
    app.use(session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false }));
    app.use(router);
    app.use((error, req, res, next) => res.status(error.status ?? 500).json({ error: error.message }));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    context.after(() => new Promise(resolve => server.close(resolve)));

    async function request(path, { body, cookie } = {}) {
        const response = await localFetch(`http://127.0.0.1:${server.address().port}${path}`, {
            method: body ? "POST" : "GET",
            headers: { Origin: origin, ...(cookie && { Cookie: cookie }), ...(body && { "Content-Type": "application/json" }) },
            body: body && JSON.stringify(body)
        });
        return { status: response.status, cookie: response.headers.get("set-cookie")?.split(";")[0], ...(await response.json()) };
    }
    async function unlock() {
        const access = await request("/session", { body: { password } });
        assert.equal(access.data.unlocked, true);
        return (path, body) => request(path, { body, cookie: access.cookie });
    }
    return { searchRequests, unlock };
}

async function waitForFetch(request, branch) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const { data } = await request(`/locations/${branch}/fetch-job`);
        if (data?.status !== "running") return data;
        await delay(10);
    }
    assert.fail("Fetch job did not finish");
}

test("the permission gate blocks any paid preflight request", async context => {
    serpApiConfig.allowBulkAnalysis = false;
    context.after(() => { serpApiConfig.allowBulkAnalysis = true; });
    const provider = await fixture(context, () => assert.fail("Unexpected search request"));
    const request = await provider.unlock();
    assert.equal((await request("/locations/branch-a/fetch-plan", {})).status, 403);
    assert.equal((await request("/locations/branch-a/reviews?pageToken=unchecked")).status, 400);
    assert.deepEqual(provider.searchRequests, []);
});

test("reuses the estimate page, retries, deduplicates and uses the full set for charts", async context => {
    const provider = await fixture(context, (token, call) => {
        if (!token) return reviewPage(reviewsBetween(1, 20), 72, "second");
        if (call === 2) return Response.json({ error: "temporary failure" }, { status: 503, headers: { "Retry-After": "0" } });
        return reviewPage(reviewsBetween(19, 72), null);
    });
    const request = await provider.unlock();
    const otherSession = await provider.unlock();
    const path = "/locations/branch-a";
    const empty = await request(`${path}/review-set?includeCharts=1`);
    assert.equal(empty.data.summary, null);
    const estimate = await request(`${path}/fetch-plan`, {});
    assert.equal(estimate.data.estimatedRequests, 2);
    assert.deepEqual(provider.searchRequests, [null]);
    const consent = { planId: estimate.data.id, approvedRequests: 3 };
    assert.equal((await otherSession(`${path}/fetch-job`, consent)).status, 409);
    assert.equal((await request(`${path}/fetch-job`, consent)).status, 202);

    const result = await waitForFetch(request, "branch-a");
    assert.equal(result.status, "complete");
    assert.equal(result.requestsMade, 3);
    assert.equal(result.pagesFetched, 2);
    assert.equal(result.receivedReviewCount, 74);
    assert.equal(result.fetchedReviewCount, 72);

    const { data: overview } = await request(`${path}/review-set?includeCharts=1`);
    assert.equal(overview.reviews.length, 5);
    assert.equal(overview.charts.reviewCount, 72);
    assert.equal(overview.charts.ratings.find(item => item.rating === 5).count, 72);
    assert.equal(overview.charts.trends[0].count, 72);
    assert.equal(overview.charts.sentiment.reduce((sum, row) => sum + row.count, 0), 72);
    assert.equal(overview.charts.categories.find(item => item.category === "Food Quality").count, 72);
    const { data: finalPage } = await request(`${path}/review-set?page=3`);
    assert.equal(finalPage.reviews.length, 22);
    assert.equal(finalPage.reviews.at(-1).id, "review-72");
    assert.deepEqual(provider.searchRequests, [null, "second", "second"]);
});

test("stops on a repeated token and returns an explicitly partial set", async context => {
    const provider = await fixture(context, token => token
        ? reviewPage([review(2), review(3)], null, "loop")
        : reviewPage([review(1), review(2)], 12, "loop"));
    const request = await provider.unlock();
    const path = "/locations/branch-b";
    const { data: plan } = await request(`${path}/fetch-plan`, {});
    await request(`${path}/fetch-job`, { planId: plan.id, approvedRequests: 10 });
    const result = await waitForFetch(request, "branch-b");
    assert.equal(result.status, "partial");
    assert.match(result.message, /repeated/);
    assert.equal(result.fetchedReviewCount, 3);
    assert.deepEqual(provider.searchRequests, [null, "loop"]);
});

test("honors the approved request budget and does not retry exhausted quota", async context => {
    const provider = await fixture(context, token => token
        ? Response.json({ error: "Your account has run out of searches." }, { status: 429 })
        : reviewPage([review(1)], 90, "next"));
    const request = await provider.unlock();
    const path = "/locations/branch-b";
    let estimate = await request(`${path}/fetch-plan`, {});
    assert.equal((await request(`${path}/fetch-job`, { planId: estimate.data.id, approvedRequests: 61 })).status, 400);
    await request(`${path}/fetch-job`, { planId: estimate.data.id, approvedRequests: 1 });
    const limited = await waitForFetch(request, "branch-b");
    assert.match(limited.message, /approved request limit/);
    assert.deepEqual(provider.searchRequests, [null]);

    estimate = await request(`${path}/fetch-plan`, {});
    await request(`${path}/fetch-job`, { planId: estimate.data.id, approvedRequests: 5 });
    const exhausted = await waitForFetch(request, "branch-b");
    assert.match(exhausted.message, /quota is exhausted/);
    assert.deepEqual(provider.searchRequests, [null, null, "next"]);
});

test("honors a short rate-limit delay and stops after reaching the confirmed budget on timeout", async context => {
    const provider = await fixture(context, (token, call) => {
        if (!token) return reviewPage([review(1)], 2, "next");
        if (call === 2) return Response.json({ error: "Hourly limit" }, { status: 429, headers: { "Retry-After": "0" } });
        throw new DOMException("Fixture timed out", "TimeoutError");
    });
    const request = await provider.unlock();
    const path = "/locations/branch-b";
    const { data: plan } = await request(`${path}/fetch-plan`, {});
    await request(`${path}/fetch-job`, { planId: plan.id, approvedRequests: 3 });
    const outcome = await waitForFetch(request, "branch-b");
    assert.equal(outcome.status, "partial");
    assert.equal(outcome.requestsMade, 3);
    assert.match(outcome.message, /did not respond in time/);
    assert.deepEqual(provider.searchRequests, [null, "next", "next"]);
});

test("keeps 30 reviews per page through backfill and saves only safe failure details", async context => {
    const searchId = "69092fde5ad117e1ca238192";
    const provider = await fixture(context, token => {
        if (!token) return reviewPage(reviewsBetween(1, 30), 65, "second");
        if (token === "second") return reviewPage(reviewsBetween(31, 60), null, "third");
        return Response.json({ error: "A raw provider message containing test-only-key", search_metadata: { id: searchId } }, { status: 400 });
    }, 30);
    const request = await provider.unlock();
    const path = "/locations/branch-b";
    assert.equal((await request(`${path}/fetch-plan`, { pageSize: 120 })).status, 400);
    const { data: plan } = await request(`${path}/fetch-plan`, { pageSize: 30 });
    assert.equal(plan.estimatedRequests, 3);
    await request(`${path}/fetch-job`, { planId: plan.id, approvedRequests: 3 });
    const outcome = await waitForFetch(request, "branch-b");
    assert.equal(outcome.status, "partial");
    assert.equal(outcome.fetchedReviewCount, 60);
    assert.equal(outcome.failedRequest, 3);
    assert.equal(outcome.providerHttpStatus, 400);
    assert.equal(outcome.providerSearchId, searchId);
    assert.doesNotMatch(JSON.stringify(outcome), /test-only-key/);
    const { data: publicSet } = await request(`${path}/review-set`);
    assert.equal(publicSet.summary.providerSearchId, undefined);
    assert.deepEqual(provider.searchRequests, [null, "second", "third"]);
});
