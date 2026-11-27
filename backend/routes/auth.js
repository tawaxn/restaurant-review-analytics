const { randomBytes, timingSafeEqual } = require("node:crypto");
const express = require("express");
const { googleConfig, googleCookieName } = require("../config/google");
const {
    googleBusinessScope, createGoogleClient, setGoogleConnection, clearGoogleConnection,
    requireGoogleClient, preventCaching, verifyGoogleAccount
} = require("../services/googleService");
const { httpError } = require("../utils/validation");

const router = express.Router();
const authorizationLifetime = 10 * 60 * 1000;

function sessionAction(req, action) {
    return new Promise((resolve, reject) => {
        req.session[action](error => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
}

function sameState(received, expected) {
    if (typeof received !== "string" || received.length !== expected.length) {
        return false;
    }
    const value = Buffer.from(received);
    const reference = Buffer.from(expected);
    return value.length === reference.length && timingSafeEqual(value, reference);
}

function redirectToSettings(res, outcome) {
    const destination = new URL("/settings", googleConfig.frontendOrigin);
    destination.searchParams.set("google", outcome);
    return res.redirect(303, destination.href);
}

router.use(preventCaching);
router.use((req, res, next) => {
    if (!googleConfig) {
        throw httpError(503, "Google OAuth is not configured.");
    }
    next();
});

router.get("/", async (req, res) => {
    const callback = new URL(googleConfig.redirectUri);
    if (req.get("Host") !== callback.host) {
        throw httpError(400, "Open Settings using the configured local Google OAuth hostname.");
    }

    const client = createGoogleClient();
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const state = randomBytes(32).toString("base64url");
    const nonce = randomBytes(32).toString("base64url");
    req.session.googleAuthorization = { state, nonce, codeVerifier, expiresAt: Date.now() + authorizationLifetime };
    await sessionAction(req, "save");

    const authorizationUrl = client.generateAuthUrl({
        access_type: "offline",
        scope: ["openid", "email", googleBusinessScope],
        prompt: "consent select_account",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256"
    });
    res.redirect(302, authorizationUrl);
});

router.get("/callback", async (req, res) => {
    const pending = req.session.googleAuthorization;
    if (!pending || Date.now() >= pending.expiresAt || !sameState(req.query.state, pending.state)) {
        throw httpError(400, "Google authorization expired or the state was invalid. Start again from Settings.");
    }

    // ใช้ state ครั้งเดียว เก็บ PKCE verifier ฝั่งเซิร์ฟเวอร์และตรวจตัวตนจาก ID token ที่ลงลายเซ็น
    delete req.session.googleAuthorization;
    await sessionAction(req, "save");
    if (req.query.error === "access_denied") {
        return redirectToSettings(res, "cancelled");
    }
    if (typeof req.query.code !== "string" || !req.query.code || req.query.code.length > 4096) {
        return redirectToSettings(res, "failed");
    }

    try {
        const client = createGoogleClient();
        const { tokens } = await client.getToken({
            code: req.query.code,
            codeVerifier: pending.codeVerifier,
            redirect_uri: googleConfig.redirectUri
        });
        if (!tokens.id_token || !tokens.access_token) {
            return redirectToSettings(res, "failed");
        }

        const verified = await client.verifyIdToken({
            idToken: tokens.id_token,
            audience: googleConfig.clientId
        });
        const identity = verified.getPayload();
        if (!identity?.sub || identity.nonce !== pending.nonce || identity.email_verified !== true
            || identity.email?.toLowerCase() !== googleConfig.adminEmail) {
            return redirectToSettings(res, "unauthorized");
        }
        client.setCredentials({
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            expiry_date: tokens.expiry_date,
            token_type: tokens.token_type
        });
        await verifyGoogleAccount(client);

        await sessionAction(req, "regenerate");
        req.session.googleAdmin = true;
        await sessionAction(req, "save");
        setGoogleConnection(req.sessionID, client);
        return redirectToSettings(res, "connected");
    } catch {
        return redirectToSettings(res, "failed");
    }
});

router.post("/disconnect", async (req, res) => {
    const client = requireGoogleClient(req);
    if (req.get("Origin") !== googleConfig.frontendOrigin) {
        throw httpError(403, "Disconnect Google from the Settings page.");
    }

    clearGoogleConnection();
    await sessionAction(req, "destroy");
    res.clearCookie(googleCookieName, { path: "/api", httpOnly: true, sameSite: "lax" });

    let revoked = true;
    try {
        await client.revokeToken(client.credentials.refresh_token ?? client.credentials.access_token);
    } catch {
        revoked = false;
    }
    res.json({ data: { revoked } });
});

module.exports = router;
