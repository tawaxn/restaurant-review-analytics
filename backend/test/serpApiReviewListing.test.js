const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readReviewFilters, listReviewsFromSets } = require("../services/serpApiReviewListing");

const locations = new Map([["silom", { title: "Silom" }], ["sathorn", { title: "Sathorn" }]]);

function list(sets, query = {}) {
    return listReviewsFromSets(new Map(sets), locations, readReviewFilters(query, locations));
}

test("filters work together across name, comment, branch, rating, sentiment and Bangkok dates", () => {
    const sameDay = "2026-11-26T17:30:00Z";
    const sets = [["silom", { summary: { lastSyncAt: "2026-11-28T00:00:00Z" }, reviews: [
        { id: "after-start", reviewerName: "Café", comment: "บริการดี", createTime: sameDay, rating: 5, reviewReply: { comment: "ขอบคุณ" } },
        { id: "before-start", reviewerName: "Café", comment: "บริการดี", createTime: "2026-11-26T16:59:59Z", rating: 5 },
        { id: "after-end", reviewerName: "Café", comment: "บริการดี", createTime: "2026-11-27T17:00:00Z", rating: 5 },
        { id: "has-comment", reviewerName: "Test", comment: "CAFE\u0301 was cozy", createTime: "2026-11-27T16:59:59Z", rating: 5 },
        { id: "wrong-sentiment", reviewerName: "Café", comment: "บริการแย่", createTime: sameDay, rating: 5 },
        { id: "wrong-rating", reviewerName: "Café", comment: "Cozy", createTime: sameDay, rating: 4 }
    ] }], ["sathorn", { summary: {}, reviews: [
        { id: "wrong-branch", reviewerName: "Café", comment: "Excellent food", createTime: sameDay, rating: 5 }
    ] }]];
    const result = list(sets, { branchId: "silom", search: "  CAFE\u0301  ", rating: "5", sentiment: "Positive",
        startDate: "2026-11-27", endDate: "2026-11-27", sort: "oldest" });
    assert.deepEqual(result.reviews.map(review => review.id), ["after-start", "has-comment"]);
    assert.equal(result.reviews[0].date, "2026-11-27");
    assert.equal(result.reviews[0].branch, "Silom");
    assert.equal(result.reviews[0].replyStatus, "Replied");
    assert.equal(result.reviews[0].reviewReply.comment, "ขอบคุณ");
    assert.ok(result.reviews[0].categories.includes("Service"));
    assert.equal(result.lastSyncAt, "2026-11-28T00:00:00Z");
});

test("paginates the sorted results and handles legacy missing fields", () => {
    const reviews = Array.from({ length: 11 }, (_, i) => ({ id: String(i + 1), rating: 4,
        createTime: new Date(Date.UTC(2026, 10, i + 1)).toISOString() }));
    const sets = [["sathorn", { summary: {}, reviews }], ["silom", { summary: {}, reviews: [{ id: "undated" }] }]];
    const first = list(sets);
    assert.deepEqual(first.pagination, { page: 1, pageSize: 10, total: 12, totalPages: 2 });
    assert.equal(first.reviews[0].id, "11");
    assert.equal(first.reviews[0].sentimentSource, "Rating");
    const oldest = list(sets, { sort: "oldest", page: "999" });
    assert.equal(oldest.pagination.page, 2);
    assert.deepEqual(oldest.reviews.map(review => review.id), ["11", "undated"]);
    assert.equal(oldest.reviews[1].customerName, "Anonymous reviewer");
    assert.equal(oldest.reviews[1].rating, null);
    assert.equal(oldest.reviews[1].sentiment, null);
});

test("rejects filters that cannot produce a valid query", () => {
    for (const query of [{ branchId: "unknown" }, { rating: "0" }, { sentiment: "other" }, { sort: "random" },
        { startDate: "2026-02-30" }, { startDate: "2026-12-01", endDate: "2026-11-27" }, { search: ["x"] }]) {
        assert.throws(() => readReviewFilters(query, locations), { status: 400 });
    }
});
