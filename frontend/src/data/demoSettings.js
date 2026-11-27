import mockReviews from "./mockReviews.js";

const storageKey = "al-saray:demo-settings";

export function loadDemoSettings() {
    try {
        const stored = JSON.parse(localStorage.getItem(storageKey));
        if (Array.isArray(stored?.branches) && Array.isArray(stored.syncHistory)
            && stored.syncedReviews && typeof stored.syncedReviews === "object"
            && !Array.isArray(stored.syncedReviews)) {
            return stored;
        }
    } catch {
        // ใช้ข้อมูลตั้งต้นเมื่อเบราว์เซอร์อ่านข้อมูลที่บันทึกไว้ไม่ได้
    }

    const branchNames = [...new Set(mockReviews.map(review => review.branch))].sort();
    return {
        branches: branchNames.map((name, index) => ({
            id: index + 1,
            sourceName: name,
            name,
            address: ""
        })),
        syncedReviews: {},
        syncHistory: []
    };
}

export function saveDemoSettings(settings) {
    localStorage.setItem(storageKey, JSON.stringify(settings));
}

export function getLastDemoSync(settings) {
    const lastSuccessfulRun = settings.syncHistory.find(run => run.status === "Success");
    return lastSuccessfulRun?.finishedAt ?? "";
}

export function getDemoReviewData() {
    const settings = loadDemoSettings();
    const syncedReviews = Object.values(settings.syncedReviews);
    const sourceReviews = syncedReviews.length ? syncedReviews : mockReviews;
    const branchNames = new Map(settings.branches.map(branch => [branch.sourceName, branch.name]));

    // ใช้ชื่อสาขาปัจจุบันโดยเก็บชื่ออ้างอิงในข้อมูลรีวิวต้นฉบับไว้
    const reviews = sourceReviews.map(review => ({
        ...review,
        branch: branchNames.get(review.branch) ?? review.branch
    }));
    const branches = [...new Set([
        ...settings.branches.map(branch => branch.name),
        ...reviews.map(review => review.branch)
    ])].sort();

    return { reviews, branches, lastSync: getLastDemoSync(settings) };
}

export function syncDemoReviews(settings) {
    const startedAt = new Date().toISOString();
    const syncedReviews = { ...settings.syncedReviews };
    let insertedCount = 0;
    let updatedCount = 0;

    // ใช้รหัสรีวิวเดิมนับเฉพาะรายการเพิ่มใหม่หรือรายการที่ข้อมูลเปลี่ยน
    for (const review of mockReviews) {
        const savedReview = syncedReviews[review.id];
        if (!savedReview) {
            insertedCount += 1;
        } else if (JSON.stringify(savedReview) !== JSON.stringify(review)) {
            updatedCount += 1;
        }
        syncedReviews[review.id] = review;
    }

    const run = {
        id: (settings.syncHistory[0]?.id ?? 0) + 1,
        status: "Success",
        totalFetched: mockReviews.length,
        insertedCount,
        updatedCount,
        startedAt,
        finishedAt: new Date().toISOString(),
        errorMessage: ""
    };
    const nextSettings = {
        ...settings,
        syncedReviews,
        syncHistory: [run, ...settings.syncHistory]
    };

    try {
        // บันทึกรีวิวและประวัติพร้อมกันเพื่อให้ยอดตรงกับข้อมูลที่บันทึกได้จริง
        saveDemoSettings(nextSettings);
        return nextSettings;
    } catch {
        const failedRun = {
            ...run,
            status: "Failed",
            insertedCount: 0,
            updatedCount: 0,
            errorMessage: "The demo sync could not be saved in this browser."
        };

        return { ...settings, syncHistory: [failedRun, ...settings.syncHistory] };
    }
}
