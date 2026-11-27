const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const express = require("express");
const cors = require("cors");
const session = require("express-session");
const { pool } = require("./config/db");
const { serpApiConfig, serpApiCookieName, serpApiCookiePath } = require("./config/serpApi");
const serpApi = require("./routes/serpApi");
const { startSerpApiSchedule } = require("./jobs/serpApiSyncSchedule");
const { httpError, getPositiveInteger } = require("./utils/validation");

const app = express();
const host = "127.0.0.1";
const port = getPositiveInteger(process.env.PORT ?? "3000", "PORT", 65535);
const frontendUrl = new URL(process.env.FRONTEND_URL ?? "http://localhost:5173").origin;
const databaseUnavailableCodes = new Set([
    "ECONNREFUSED", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST", "ER_CON_COUNT_ERROR"
]);

app.disable("x-powered-by");
app.use(cors({
    origin(origin, callback) {
        if (!origin || origin === frontendUrl) {
            callback(null, true);
        } else {
            callback(httpError(403, "Origin is not allowed."));
        }
    },
    credentials: true
}));
app.use(express.json({ limit: "16kb" }));
if (serpApiConfig) {
    // เซสชันนี้ใช้สำหรับหน้าอ่านรีวิว SerpApi บนเครื่องพัฒนาเท่านั้น
    app.use("/api/serpapi", session({
        name: serpApiCookieName,
        secret: serpApiConfig.sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: { path: serpApiCookiePath, httpOnly: true, sameSite: "strict", maxAge: 8 * 60 * 60 * 1000 }
    }));
}

app.get("/api/health", async (req, res) => {
    try {
        await pool.execute("SELECT 1");
        res.json({ status: "ok", database: "connected", reviewSource: "serpapi" });
    } catch {
        res.status(503).json({ status: "unavailable", database: "disconnected", reviewSource: "serpapi" });
    }
});

app.use("/api/serpapi", serpApi);

app.use((req, res) => {
    res.status(404).json({ error: "API route not found." });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Invalid JSON request body." });
    }
    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ error: "A branch with that name already exists." });
    }
    if (databaseUnavailableCodes.has(error.code)) {
        return res.status(503).json({ error: "Database connection is unavailable." });
    }
    if (error.status >= 400 && error.status <= 599) {
        return res.status(error.status).json({ error: error.message });
    }

    console.error("API request failed:", error.code ?? error.name);
    return res.status(500).json({ error: "An unexpected error occurred." });
});

app.listen(port, host, error => {
    if (error) {
        console.error("API server failed to start:", error.code);
        process.exitCode = 1;
        return;
    }
    console.log(`Al Saray review API listening at http://${host}:${port}`);
    startSerpApiSchedule();
});
