// ข้อมูลจำลองสำหรับทดสอบ Dashboard โดยกำหนดหมวดของแต่ละรีวิวไว้ล่วงหน้า

const mockReviews = [
    {
        id: 1,
        customerName: "Sarah M.",
        rating: 5,
        comment: "Excellent food and service!",
        sentiment: "Positive",
        categories: ["Food Quality", "Service"],
        branch: "Branch A",
        date: "2026-11-26",
        replyStatus: "Replied"
    },
    {
        id: 2,
        customerName: "Ahmed K.",
        rating: 4,
        comment: "Good food and atmosphere.",
        sentiment: "Positive",
        categories: ["Food Quality", "Atmosphere"],
        branch: "Branch B",
        date: "2026-11-25",
        replyStatus: "Pending"
    },
    {
        id: 3,
        customerName: "John D.",
        rating: 2,
        comment: "Waiting time was too long.",
        sentiment: "Negative",
        categories: ["Waiting Time"],
        branch: "Branch A",
        date: "2026-11-24",
        replyStatus: "Pending"
    },
    {
        id: 4,
        customerName: "Lisa T.",
        rating: 3,
        comment: "The restaurant has indoor seating.",
        sentiment: "Neutral",
        categories: ["Atmosphere"],
        branch: "Branch C",
        date: "2026-11-23",
        replyStatus: "Replied"
    },
    {
        id: 5,
        customerName: "David R.",
        rating: 5,
        comment: "Amazing experience!",
        sentiment: "Positive",
        categories: ["Other"],
        branch: "Branch B",
        date: "2026-11-22",
        replyStatus: "Replied"
    },
    {
        id: 6,
        customerName: "Somchai",
        rating: 5,
        comment: "อาหารอร่อย พนักงานบริการดีมาก",
        sentiment: "Positive",
        categories: ["Taste", "Service"],
        branch: "Branch A",
        date: "2026-11-21",
        replyStatus: "Pending"
    },
    {
        id: 7,
        customerName: "Suda",
        rating: 2,
        comment: "รออาหารนาน ราคาแพง",
        sentiment: "Negative",
        categories: ["Waiting Time", "Price"],
        branch: "Branch C",
        date: "2026-11-20",
        replyStatus: "Pending"
    },
    {
        id: 8,
        customerName: "Narin",
        rating: 5,
        comment: "โต๊ะและพื้นที่รับประทานอาหารสะอาดมาก",
        sentiment: "Positive",
        categories: ["Cleanliness"],
        branch: "Branch C",
        date: "2026-11-03",
        replyStatus: "Replied"
    },
    {
        id: 9,
        customerName: "Maya P.",
        rating: 4,
        comment: "The staff were friendly and helped us choose a dish.",
        sentiment: "Positive",
        categories: ["Service"],
        branch: "Branch B",
        date: "2026-10-22",
        replyStatus: "Replied"
    },
    {
        id: 10,
        customerName: "Pete L.",
        rating: 2,
        comment: "The lunch set was expensive for the portion size.",
        sentiment: "Negative",
        categories: ["Price"],
        branch: "Branch C",
        date: "2026-10-09",
        replyStatus: "Pending"
    },
    {
        id: 11,
        customerName: "Fah",
        rating: 3,
        comment: "The restaurant offers a separate lunch menu.",
        sentiment: "Neutral",
        categories: ["Other"],
        branch: "Branch A",
        date: "2026-10-02",
        replyStatus: "Pending"
    },
    {
        id: 12,
        customerName: "Kim W.",
        rating: 2,
        comment: "The food tasted bland and took a long time to arrive.",
        sentiment: "Negative",
        categories: ["Taste", "Waiting Time"],
        branch: "Branch B",
        date: "2026-09-23",
        replyStatus: "Replied"
    },
    {
        id: 13,
        customerName: "Mei L.",
        rating: 5,
        comment: "The dishes were delicious and the dining room was clean.",
        sentiment: "Positive",
        categories: ["Taste", "Cleanliness"],
        branch: "Branch A",
        date: "2026-09-10",
        replyStatus: "Replied"
    }
];

export default mockReviews;
