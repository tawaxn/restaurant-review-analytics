const { analyzeSentiment } = require("./sentimentService");
const { analyzeCategories } = require("./categoryService");
const { getPage, getPositiveInteger, getQueryString, httpError } = require("../utils/validation");

const pageSize = 10;
const bangkokOffsetMs = 7 * 60 * 60 * 1000;
const sentiments = ["Positive", "Neutral", "Negative"];

function validDate(query, name) {
    const value = getQueryString(query, name);
    if (!value) return "";
    const date = new Date(`${value}T00:00:00Z`);
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw httpError(400, `${name} must be a valid date in YYYY-MM-DD format.`);
    }
    return value;
}

function readReviewFilters(query, locations) {
    const branchId = getQueryString(query, "branchId");
    if (branchId && !locations.has(branchId)) throw httpError(400, "Choose a configured branch.");

    const search = getQueryString(query, "search");
    if (search.length > 200) throw httpError(400, "Search must be 200 characters or fewer.");

    const rating = getQueryString(query, "rating");
    const sentiment = getQueryString(query, "sentiment");
    if (sentiment && !sentiments.includes(sentiment)) throw httpError(400, "Choose Positive, Neutral, or Negative.");

    const sort = getQueryString(query, "sort") || "newest";
    if (sort !== "newest" && sort !== "oldest") throw httpError(400, "Choose newest or oldest.");

    const startDate = validDate(query, "startDate");
    const endDate = validDate(query, "endDate");
    if (startDate && endDate && startDate > endDate) throw httpError(400, "Start date must be on or before the end date.");

    return {
        branchIds: branchId ? [branchId] : [...locations.keys()],
        search: search.normalize("NFC").toLowerCase(),
        rating: rating ? getPositiveInteger(rating, "rating", 5) : null,
        sentiment, sort, startDate, endDate, page: getPage(query)
    };
}

function matchesSearch(name, comment, search) {
    return [name, comment].some(value => typeof value === "string"
        && value.normalize("NFC").toLowerCase().includes(search));
}

function getAnalysis(comment, rating) {
    // ใช้กฎเดียวกับ Dashboard และรองรับข้อมูลเดิมที่อาจไม่มีทั้งข้อความและคะแนน
    if (!comment.trim() && rating === null) return null;
    return analyzeSentiment(comment, rating);
}

function listReviewsFromSets(sets, locations, filters) {
    const entries = [];
    let lastSyncAt = null;
    for (const branchId of filters.branchIds) {
        const set = sets.get(branchId);
        if (!set) continue;
        const syncedAt = set.summary.lastSyncAt ?? set.summary.finishedAt;
        if (Number.isFinite(Date.parse(syncedAt)) && (!lastSyncAt || Date.parse(syncedAt) > Date.parse(lastSyncAt))) {
            lastSyncAt = syncedAt;
        }
        for (const review of set.reviews) {
            const rating = Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 ? review.rating : null;
            const comment = typeof review.comment === "string" ? review.comment : "";
            if (filters.rating !== null && rating !== filters.rating) continue;
            if (filters.search && !matchesSearch(review.reviewerName, comment, filters.search)) continue;

            // กรองวันแบบรวมทั้งวันเริ่มต้นและวันสิ้นสุดตามเวลาไทย
            const postedAt = Date.parse(review.createTime);
            const date = Number.isFinite(postedAt) ? new Date(postedAt + bangkokOffsetMs).toISOString().slice(0, 10) : null;
            if ((filters.startDate && (!date || date < filters.startDate)) || (filters.endDate && (!date || date > filters.endDate))) continue;

            const analysis = filters.sentiment ? getAnalysis(comment, rating) : null;
            if (filters.sentiment && analysis?.sentiment !== filters.sentiment) continue;
            entries.push({ branchId, review, date, postedAt, rating, comment, analysis });
        }
    }

    const direction = filters.sort === "oldest" ? 1 : -1;
    entries.sort((a, b) => {
        const aDate = Number.isFinite(a.postedAt) ? a.postedAt * direction : Infinity;
        const bDate = Number.isFinite(b.postedAt) ? b.postedAt * direction : Infinity;
        if (aDate !== bDate) return aDate - bDate;
        return a.branchId.localeCompare(b.branchId) || a.review.id.localeCompare(b.review.id);
    });

    const total = entries.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, totalPages);
    const offset = (page - 1) * pageSize;
    const rows = entries.slice(offset, offset + pageSize).map(({ branchId, review, date, rating, comment, analysis }) => {
        const result = analysis ?? getAnalysis(comment, rating);
        return {
            id: review.id,
            branchId,
            branch: locations.get(branchId).title,
            customerName: typeof review.reviewerName === "string" && review.reviewerName.trim() ? review.reviewerName : "Anonymous reviewer",
            rating,
            comment,
            date,
            sentiment: result?.sentiment ?? null,
            sentimentSource: result?.source ?? null,
            categories: result ? analyzeCategories(result).map(item => item.category) : [],
            replyStatus: review.reviewReply ? "Replied" : "Pending",
            reviewReply: review.reviewReply ?? null
        };
    });
    return {
        reviews: rows, pagination: { page, pageSize, total, totalPages }, lastSyncAt
    };
}

module.exports = { readReviewFilters, listReviewsFromSets };
