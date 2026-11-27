const { OAuth2Client } = require("google-auth-library");
const { googleConfig, googleSessionDuration } = require("../config/google");
const { httpError } = require("../utils/validation");

const googleBusinessScope = "https://www.googleapis.com/auth/business.manage";
const accountApi = "https://mybusinessaccountmanagement.googleapis.com/v1";
const locationApi = "https://mybusinessbusinessinformation.googleapis.com/v1";
const reviewApi = "https://mybusiness.googleapis.com/v4";

// เก็บ OAuth client ของผู้ดูแลในหน่วยความจำเท่านั้น และผูกกับ session หลังล็อกอิน
let connection = null;
let expiryTimer = null;

function createGoogleClient() {
    return new OAuth2Client(googleConfig.clientId, googleConfig.clientSecret, googleConfig.redirectUri);
}

function setGoogleConnection(sessionId, client) {
    clearGoogleConnection();
    connection = { sessionId, client, expiresAt: Date.now() + googleSessionDuration };
    expiryTimer = setTimeout(clearGoogleConnection, googleSessionDuration);
    expiryTimer.unref();
}

function clearGoogleConnection() {
    clearTimeout(expiryTimer);
    expiryTimer = null;
    connection = null;
}

function getGoogleClient(req) {
    if (connection && connection.expiresAt <= Date.now()) {
        clearGoogleConnection();
    }
    if (!connection || !req.session?.googleAdmin || connection.sessionId !== req.sessionID) {
        return null;
    }
    return connection.client;
}

function requireGoogleClient(req) {
    if (!googleConfig) {
        throw httpError(503, "Google Business Profile preview is not configured.");
    }
    const client = getGoogleClient(req);
    if (!client) {
        throw httpError(401, "Sign in with the authorized Google account to view Google reviews.");
    }
    return client;
}

function preventCaching(req, res, next) {
    res.set({ "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" });
    next();
}

async function fetchGoogle(client, url) {
    try {
        // OAuth2Client ต่ออายุ access token เมื่อหมดอายุโดยใช้ refresh token ที่อยู่ฝั่ง Backend
        const { data } = await client.request({
            url: url.toString(),
            method: "GET",
            timeout: 10000,
            retry: false
        });
        return data;
    } catch (error) {
        const status = error.response?.status;
        if (status === 401 || error.response?.data?.error === "invalid_grant") {
            if (connection?.client === client) {
                clearGoogleConnection();
            }
            throw httpError(401, "Google access expired or was revoked. Connect again from Settings.");
        }
        if (status === 403 || status === 404) {
            throw httpError(403, "Google could not authorize this account or location. Check API access and ownership.");
        }
        if (status === 429) {
            throw httpError(429, "Google's request limit was reached. Try again later.");
        }
        throw httpError(502, "Google Business Profile could not be reached. Try again later.");
    }
}

async function verifyGoogleAccount(client) {
    const accountName = `accounts/${googleConfig.accountId}`;
    const url = new URL(`${accountApi}/${accountName}`);
    url.searchParams.set("fields", "name");
    const account = await fetchGoogle(client, url);
    if (account?.name !== accountName) {
        throw httpError(403, "Google did not return the configured business account.");
    }
}

async function listGoogleLocations(client) {
    return Promise.all(googleConfig.locationIds.map(async id => {
        const name = `locations/${id}`;
        const url = new URL(`${locationApi}/${name}`);
        url.searchParams.set("readMask", "name,title");
        const location = await fetchGoogle(client, url);
        if (location?.name !== name) {
            throw httpError(403, "Google did not return the configured location.");
        }
        return { id, title: location.title ?? name };
    }));
}

async function listGoogleReviews(client, locationId, pageToken) {
    if (!googleConfig.locationIds.includes(locationId)) {
        throw httpError(403, "This Google location is outside the configured branches.");
    }

    const parent = `accounts/${googleConfig.accountId}/locations/${locationId}`;
    const url = new URL(`${reviewApi}/${parent}/reviews`);
    url.searchParams.set("pageSize", "10");
    if (pageToken) {
        url.searchParams.set("pageToken", pageToken);
    }

    // ตอบเฉพาะฟิลด์ที่ใช้แสดงผล โดยไม่บันทึกหรือวิเคราะห์ข้อความจริง
    const result = await fetchGoogle(client, url);
    const reviews = (result.reviews ?? []).map(review => ({
        id: review.reviewId,
        reviewerName: review.reviewer?.isAnonymous ? null : (review.reviewer?.displayName ?? null),
        starRating: review.starRating,
        comment: review.comment ?? null,
        createTime: review.createTime,
        updateTime: review.updateTime,
        reviewReply: review.reviewReply ? {
            comment: review.reviewReply.comment,
            updateTime: review.reviewReply.updateTime
        } : null
    }));
    return {
        reviews,
        nextPageToken: result.nextPageToken ?? null,
        totalReviewCount: result.totalReviewCount ?? null,
        averageRating: result.averageRating ?? null
    };
}

module.exports = {
    googleBusinessScope, createGoogleClient, setGoogleConnection, clearGoogleConnection,
    getGoogleClient, requireGoogleClient, preventCaching, verifyGoogleAccount,
    listGoogleLocations, listGoogleReviews
};
