const cron = require("node-cron");
const { serpApiConfig } = require("../config/serpApi");
const { runAutomaticSync } = require("../services/serpApiSync");

const syncTimezone = "Asia/Bangkok";
let task;

async function kickSerpApiSync(trigger = "startup") {
    try {
        await runAutomaticSync(trigger);
    } catch (error) {
        if (error.status !== 409) console.warn("SerpApi automatic sync could not run:", error.code ?? error.name);
    }
}

function startSerpApiSchedule() {
    if (task || !serpApiConfig?.allowStorage) return;
    // งาน Mock ใช้ตารางและตัวจัดตารางเดิม ส่วนงานจริงรอเพดานที่อนุมัติใน MariaDB
    task = cron.schedule("0 0 * * *", () => kickSerpApiSync("scheduled"), {
        timezone: syncTimezone,
        noOverlap: true
    });
    void kickSerpApiSync();
}

function getNextSerpApiSync() {
    return task?.getNextRun() ?? null;
}

module.exports = { startSerpApiSchedule, getNextSerpApiSync, kickSerpApiSync, syncTimezone };
