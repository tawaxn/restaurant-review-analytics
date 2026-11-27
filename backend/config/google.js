const googleCookieName = "al-saray.google";
const googleSessionDuration = 8 * 60 * 60 * 1000;

function isLocalHttp(url) {
    return url.protocol === "http:"
        && ["localhost", "127.0.0.1"].includes(url.hostname)
        && !url.username && !url.password;
}

function loadGoogleConfig(env) {
    if (env.ENABLE_GOOGLE_PREVIEW !== "true") {
        return null;
    }

    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
    const adminEmail = env.GOOGLE_ADMIN_EMAIL?.trim().toLowerCase();
    const accountId = env.GOOGLE_ACCOUNT_ID?.trim();
    const locationIds = [...new Set((env.GOOGLE_LOCATION_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean))];
    const sessionSecret = env.SESSION_SECRET;
    const isId = value => typeof value === "string" && /^\d{1,32}$/.test(value);

    if (!clientId || !clientSecret || !adminEmail || !/^[^\s@]+@[^\s@]+$/.test(adminEmail)
        || !isId(accountId) || !locationIds.length || !locationIds.every(isId)
        || !sessionSecret || Buffer.byteLength(sessionSecret) < 32) {
        console.warn("Google preview is disabled. Check the required OAuth, admin, account, location, and session settings.");
        return null;
    }

    try {
        const frontend = new URL(env.FRONTEND_URL ?? "http://localhost:5173");
        const redirect = new URL(env.GOOGLE_REDIRECT_URI ?? "");

        // คุกกี้ SameSite ต้องใช้ชื่อโฮสต์เดียวกันสำหรับหน้า Vue และ OAuth callback
        if (!isLocalHttp(frontend) || !isLocalHttp(redirect) || frontend.hostname !== redirect.hostname
            || frontend.href !== frontend.origin + "/" || redirect.pathname !== "/api/auth/google/callback"
            || redirect.search || redirect.hash) {
            throw new Error("Invalid local origins.");
        }

        return {
            clientId, clientSecret, adminEmail, accountId, locationIds, sessionSecret,
            frontendOrigin: frontend.origin,
            redirectUri: redirect.href
        };
    } catch {
        console.warn("Google preview is disabled. FRONTEND_URL and GOOGLE_REDIRECT_URI must use the same local hostname.");
        return null;
    }
}

module.exports = {
    googleConfig: loadGoogleConfig(process.env),
    googleCookieName,
    googleSessionDuration
};
