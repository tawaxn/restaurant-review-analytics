// แหล่งรีวิวเข้าจำลองสำหรับ Sync แยกจากข้อมูลย้อนหลัง 120 รายการใน seed.sql
const mockReviews = [
    {
        id: "demo-review-sync-001", branchKey: "A", customerName: "แพร",
        rating: 5, comment: "อาหารอร่อย พนักงานบริการดีมาก", reviewDate: "2026-11-26T09:15:00.000Z"
    },
    {
        id: "demo-review-sync-002", branchKey: "A", customerName: "Eli R.",
        rating: 2, comment: "The wait was long and the table was dirty.", reviewDate: "2026-11-26T10:15:00.000Z"
    },
    {
        id: "demo-review-sync-003", branchKey: "A", customerName: "พลอย",
        rating: 3, comment: "อาหารอร่อย แต่ราคาแพง", reviewDate: "2026-11-26T11:15:00.000Z"
    },
    {
        id: "demo-review-sync-004", branchKey: "B", customerName: "Layla H.",
        rating: 5, comment: "The atmosphere was comfortable and staff were friendly.",
        reviewDate: "2026-11-26T09:30:00.000Z", replyStatus: "Replied"
    },
    {
        id: "demo-review-sync-005", branchKey: "B", customerName: "วิน",
        rating: 2, comment: "อาหารไม่อร่อยและรอนาน", reviewDate: "2026-11-26T10:30:00.000Z"
    },
    {
        id: "demo-review-sync-006", branchKey: "B", customerName: "Owen M.",
        rating: 3, comment: null, reviewDate: "2026-11-26T11:30:00.000Z"
    },
    {
        id: "demo-review-sync-007", branchKey: "C", customerName: "เจน",
        rating: 4, comment: "โต๊ะสะอาดและอาหารไม่แพง", reviewDate: "2026-11-26T09:45:00.000Z"
    },
    {
        id: "demo-review-sync-008", branchKey: "C", customerName: "Rina L.",
        rating: 2, comment: "The food was not good.", reviewDate: "2026-11-26T10:45:00.000Z",
        updatedAt: "2026-11-26T12:45:00.000Z", replyStatus: "Replied"
    },
    {
        id: "demo-review-sync-009", branchKey: "C", customerName: "ธาร",
        rating: 5, comment: null, reviewDate: "2026-11-26T11:45:00.000Z"
    }
];

function getMockReviewsPage(branchKey, offset = 0) {
    const pageSize = 2;
    const reviews = mockReviews.filter(review => review.branchKey === branchKey);
    const nextOffset = offset + pageSize;
    return {
        reviews: reviews.slice(offset, nextOffset),
        nextOffset: nextOffset < reviews.length ? nextOffset : null
    };
}

module.exports = { getMockReviewsPage };
