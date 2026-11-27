const reviewDateFormatter = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
});

const syncTimeFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short"
});

function formatDate(date, formatter) {
    if (!date) {
        return "—";
    }

    const parsedDate = new Date(date);
    return Number.isNaN(parsedDate.getTime()) ? "—" : formatter.format(parsedDate);
}

// วันที่รีวิวเก็บเฉพาะวัน จึงใช้ UTC เพื่อคงวันเดิมในทุกเขตเวลา
export function formatReviewDate(date) {
    return formatDate(date, reviewDateFormatter);
}

export function formatSyncTime(date) {
    return formatDate(date, syncTimeFormatter);
}
