const { serpApiConfig } = require("../config/serpApi");
const { httpError } = require("../utils/validation");

const reviewsPerRequest = 60;

function providerError(status, message, code, retryAfterMs = null, details = {}) {
    return Object.assign(httpError(status, message), { code, retryAfterMs, ...details });
}

function getResponseDetails(response, result) {
    const id = result?.search_metadata?.id;
    return { providerHttpStatus: response.status, providerSearchId: typeof id === "string" && /^[a-f0-9]{24}$/i.test(id) ? id : null };
}

function getRetryDelay(response) {
    const value = response.headers.get("retry-after");
    if (!value) return null;
    return /^\d+$/.test(value) ? Number(value) * 1000 : Math.max(0, Date.parse(value) - Date.now());
}

async function requestSerpApi(url) {
    let response;
    let result;
    try {
        response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
        result = await response.json().catch(error => {
            if (error instanceof SyntaxError) return null;
            throw error;
        });
    } catch (error) {
        const timeout = error.name === "TimeoutError" || error.name === "AbortError";
        throw providerError(timeout ? 504 : 502, "SerpApi did not respond in time or could not be reached.", "temporary");
    }

    // เก็บเฉพาะรหัสสถานะและ search ID ที่ตรวจรูปแบบแล้ว ไม่ส่งข้อความดิบหรือ URL กลับ
    const details = getResponseDetails(response, result);
    if (response.status === 401 || response.status === 403) {
        throw providerError(503, "SerpApi rejected the configured key or account.", "access", null, details);
    }
    if (response.status === 429) {
        const exhausted = typeof result?.error === "string" && /run out of searches|no searches remaining/i.test(result.error);
        throw exhausted
            ? providerError(429, "SerpApi search quota is exhausted.", "quota", null, details)
            : providerError(429, "SerpApi is limiting requests. Check the hourly allowance.", "rate_limit", getRetryDelay(response), details);
    }
    if (response.status >= 500) {
        throw providerError(502, "SerpApi returned a temporary server error.", "temporary", getRetryDelay(response), details);
    }
    if (!response.ok || !result || result.error) {
        const errorText = typeof result?.error === "string" ? result.error : "";
        const failureBeforeToken = /\b(?:invalid|expired)\s+(?:next[\s_-]*page[\s_-]*token|pagination token|page token)/i;
        const failureAfterToken = /\b(?:next[\s_-]*page[\s_-]*token|pagination token|page token)\s+(?:(?:is|has)\s+)?(?:invalid|expired)/i;
        const invalidToken = url.searchParams.has("next_page_token") && (failureBeforeToken.test(errorText) || failureAfterToken.test(errorText));
        if (invalidToken) throw providerError(502, "SerpApi reported an invalid or expired pagination token.", "invalid_token", null, details);
        throw providerError(502, "SerpApi did not return a successful response.", "provider_response", null, details);
    }
    return { result, details };
}

async function getSerpApiAllowance() {
    const url = new URL("https://serpapi.com/account.json");
    url.searchParams.set("api_key", serpApiConfig.apiKey);
    const { result } = await requestSerpApi(url);
    const remainingSearches = result.total_searches_left ?? result.plan_searches_left;
    const hourlyLimit = result.account_rate_limit_per_hour;
    const hourlyUsage = result.this_hour_searches;
    if (![remainingSearches, hourlyLimit, hourlyUsage].every(Number.isSafeInteger)
        || remainingSearches < 0 || hourlyLimit < 1 || hourlyUsage < 0) {
        throw providerError(502, "SerpApi did not provide a usable quota estimate.", "provider_response");
    }
    return { remainingSearches, hourlyLimit, hourlyRemaining: Math.max(0, hourlyLimit - hourlyUsage) };
}

async function listSerpApiReviews(location, pageToken = "", pageSize = reviewsPerRequest) {
    const url = new URL("https://serpapi.com/search.json");
    url.search = new URLSearchParams({
        engine: "google_maps_reviews",
        [location.parameter]: location.value,
        sort_by: "newestFirst",
        hl: "th",
        num: String(pageSize),
        api_key: serpApiConfig.apiKey
    }).toString();
    if (pageToken) {
        url.searchParams.set("next_page_token", pageToken);
    }

    const { result, details } = await requestSerpApi(url);
    if (result.search_metadata?.status !== "Success"
        || (result.reviews !== undefined && !Array.isArray(result.reviews))) {
        throw providerError(502, "SerpApi did not return a successful review page. Check the location settings.", "provider_response", null, details);
    }

    // คงข้อความต้นฉบับและข้ามรีวิวจากแหล่งอื่นหรือรายการที่ระบุรหัสไม่ได้
    const reviews = (result.reviews ?? [])
        .filter(review => typeof review?.review_id === "string" && review.review_id.trim() && review.review_id.length <= 255
            && (!review.source || review.source === "Google"))
        .map(review => ({
            id: review.review_id,
            reviewerName: review.user?.name ?? null,
            rating: Number.isFinite(review.rating) ? review.rating : null,
            comment: review.extracted_snippet?.original ?? review.snippet ?? null,
            createTime: review.iso_date ?? null,
            updateTime: review.iso_date_of_last_edit ?? null,
            reviewReply: review.response ? {
                comment: review.response.extracted_snippet?.original ?? review.response.snippet ?? null,
                updateTime: review.response.iso_date_of_last_edit ?? review.response.iso_date ?? null
            } : null
        }));

    const token = result.serpapi_pagination?.next_page_token;
    const total = result.place_info?.reviews;
    return {
        reviews,
        receivedReviewCount: result.reviews?.length ?? 0,
        nextPageToken: typeof token === "string" && token.length <= 4096 ? token || null : null,
        invalidNextPageToken: token != null && (typeof token !== "string" || token.length > 4096),
        totalReviewCount: Number.isSafeInteger(total) && total >= 0 ? total : null,
        averageRating: Number.isFinite(result.place_info?.rating) ? result.place_info.rating : null
    };
}

module.exports = { listSerpApiReviews, getSerpApiAllowance, reviewsPerRequest };
