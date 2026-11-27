const mysql = require("mysql2/promise");

// ค่าเริ่มต้นสำหรับ XAMPP บนเครื่องพัฒนา
const pool = mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME ?? "restaurant_review_db",
    charset: "utf8mb4",
    timezone: "Z",
    connectionLimit: 5,
    connectTimeout: 5000
});

module.exports = { pool, demoRestaurantName: "Al Saray" };
