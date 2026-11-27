const cron = require("node-cron");
const { CronExpressionParser } = require("cron-parser");
const { syncReviews } = require("../services/syncService");

let task = null;

async function runAutomaticSync(syncType, scheduledFor) {
    try {
        await syncReviews(syncType, scheduledFor);
    } catch (error) {
        if (error.status !== 409) {
            console.error(`${syncType} review sync failed:`, error.code ?? error.message);
        }
    }
}

function startReviewSchedule() {
    const expression = process.env.SYNC_CRON ?? "0 0 * * *";
    const timezone = process.env.SYNC_TIMEZONE ?? "Asia/Bangkok";

    try {
        if (!cron.validate(expression)) {
            throw new Error("Invalid SYNC_CRON expression.");
        }

        // ตรวจรอบล่าสุดเมื่อเปิด Backend เพราะการซิงก์หนึ่งครั้งอ่านข้อมูลจำลองครบทั้งชุด
        const latestDue = CronExpressionParser.parse(expression, {
            tz: timezone,
            currentDate: new Date(Date.now() + 1)
        }).prev().toDate();

        task = cron.schedule(expression, context => runAutomaticSync("Scheduled", context.date), {
            timezone,
            noOverlap: true
        });
        void runAutomaticSync("Catch-up", latestDue);
    } catch (error) {
        console.error("Review schedule could not start:", error.message);
    }
}

function getNextScheduledSync() {
    return task?.getNextRun() ?? null;
}

module.exports = { startReviewSchedule, getNextScheduledSync };
