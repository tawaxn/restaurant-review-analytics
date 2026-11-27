const serpApiCookieName = "al-saray.serpapi";
const serpApiCookiePath = "/api/serpapi";

function loadSerpApiConfig(env) {
    if (env.ENABLE_SERPAPI_PREVIEW !== "true") {
        return null;
    }

    const apiKey = env.SERPAPI_API_KEY?.trim();
    const adminPassword = env.SERPAPI_ADMIN_PASSWORD;
    const sessionSecret = env.SESSION_SECRET;

    try {
        const source = JSON.parse(env.SERPAPI_LOCATIONS ?? "[]");
        if (!apiKey || !adminPassword || adminPassword.length < 16 || adminPassword.length > 256
            || !sessionSecret || Buffer.byteLength(sessionSecret) < 32 || !Array.isArray(source) || !source.length) {
            throw new Error("Missing settings.");
        }

        // รับเฉพาะสาขาที่ผู้ดูแลกำหนดไว้ใน Backend
        const locations = new Map();
        for (const location of source) {
            const { id, title, dataId, placeId } = location;
            const hasDataId = Boolean(dataId);
            const hasPlaceId = Boolean(placeId);
            if (typeof id !== "string" || !/^[a-z0-9-]{1,50}$/.test(id) || locations.has(id)
                || typeof title !== "string" || !title.trim() || title.length > 150
                || hasDataId === hasPlaceId
                || (hasDataId && (typeof dataId !== "string" || !/^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(dataId)))
                || (hasPlaceId && (typeof placeId !== "string" || !/^[A-Za-z0-9_-]{1,255}$/.test(placeId)))) {
                throw new Error("Invalid location.");
            }

            locations.set(id, {
                id, title: title.trim(),
                parameter: hasDataId ? "data_id" : "place_id",
                value: hasDataId ? dataId : placeId
            });
        }

        const requestLimit = Number(env.SERPAPI_BULK_REQUEST_LIMIT ?? 500);
        const editLookbackDays = Number(env.SERPAPI_EDIT_LOOKBACK_DAYS ?? 7);
        const allowBulkAnalysis = env.SERPAPI_ALLOW_BULK_ANALYSIS === "true";
        return {
            apiKey, adminPassword, sessionSecret, locations, allowBulkAnalysis,
            allowStorage: allowBulkAnalysis && env.SERPAPI_ALLOW_STORAGE === "true",
            bulkRequestLimit: Number.isInteger(requestLimit) && requestLimit >= 1 && requestLimit <= 1000
                ? requestLimit : 500,
            editLookbackDays: Number.isInteger(editLookbackDays) && editLookbackDays >= 1 && editLookbackDays <= 30
                ? editLookbackDays : 7
        };
    } catch {
        console.warn("SerpApi preview is disabled. Check the API key, admin password, session secret and locations.");
        return null;
    }
}

module.exports = { serpApiConfig: loadSerpApiConfig(process.env), serpApiCookieName, serpApiCookiePath };
