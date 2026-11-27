const { analyzeSentiment } = require("./sentimentService");
const { analyzeCategories, categoryNames } = require("./categoryService");

const bangkokMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit"
});

function summarizeReviews(reviews) {
    const monthCounts = new Map();
    const ratingCounts = new Map([1, 2, 3, 4, 5].map(rating => [rating, 0]));
    const sentimentCounts = new Map(["Positive", "Neutral", "Negative"].map(sentiment => [sentiment, 0]));
    const categoryCounts = new Map(categoryNames.map(category => [category, 0]));
    let ratingBasedCount = 0;

    // ใช้ชุดรีวิวเดียวกันคำนวณทั้งสี่กราฟ แม้หน้าเว็บจะแสดงรายการเพียงบางส่วน
    for (const review of reviews) {
        const date = review.createTime ? new Date(review.createTime) : null;
        if (date && !Number.isNaN(date.getTime())) {
            const parts = bangkokMonth.formatToParts(date);
            const year = parts.find(part => part.type === "year").value;
            const month = parts.find(part => part.type === "month").value;
            const key = year + "-" + month;
            monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
        }

        const hasRating = ratingCounts.has(review.rating);
        if (hasRating) {
            ratingCounts.set(review.rating, ratingCounts.get(review.rating) + 1);
        }
        const comment = typeof review.comment === "string" ? review.comment : "";
        if (!comment.trim() && !hasRating) {
            continue;
        }

        const analysis = analyzeSentiment(comment, review.rating);
        sentimentCounts.set(analysis.sentiment, sentimentCounts.get(analysis.sentiment) + 1);
        if (analysis.source === "Rating") {
            ratingBasedCount += 1;
        }
        for (const { category } of analyzeCategories(analysis)) {
            categoryCounts.set(category, categoryCounts.get(category) + 1);
        }
    }

    return {
        reviewCount: reviews.length,
        ratingBasedCount,
        trends: [...monthCounts.keys()].sort().map(month => ({ month, count: monthCounts.get(month) })),
        ratings: [...ratingCounts].map(([rating, count]) => ({ rating, count })),
        sentiment: [...sentimentCounts].map(([sentiment, count]) => ({ sentiment, count })),
        categories: [...categoryCounts].map(([category, count]) => ({ category, count }))
    };
}

module.exports = { summarizeReviews };
