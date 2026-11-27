-- ข้อมูลสมมติสำหรับทดสอบเท่านั้น ให้นำเข้า schema.sql ก่อน
-- หลังนำเข้า ใช้ npm run analyze:demo จากโฟลเดอร์ backend เพื่อคำนวณป้ายด้วยกฎในแอป
USE restaurant_review_db;
SET NAMES utf8mb4;

DROP TEMPORARY TABLE IF EXISTS demo_review_rows, demo_review_patterns;
START TRANSACTION;

INSERT INTO restaurants (name)
VALUES ('Al Saray')
ON DUPLICATE KEY UPDATE id = restaurants.id;

SET @demo_restaurant_id = (SELECT id FROM restaurants WHERE name = 'Al Saray');

INSERT INTO branches (restaurant_id, branch_name, address, demo_key)
VALUES
    (@demo_restaurant_id, 'Branch A', 'Demo address A, Bangkok', 'A'),
    (@demo_restaurant_id, 'Branch B', 'Demo address B, Bangkok', 'B'),
    (@demo_restaurant_id, 'Branch C', 'Demo address C, Bangkok', 'C')
ON DUPLICATE KEY UPDATE id = branches.id;

INSERT INTO categories (category_name)
VALUES
    ('Food Quality'),
    ('Taste'),
    ('Service'),
    ('Price'),
    ('Cleanliness'),
    ('Atmosphere'),
    ('Waiting Time'),
    ('Other')
ON DUPLICATE KEY UPDATE id = categories.id;

-- สร้างตัวอย่างภาษาไทยและอังกฤษ รวมทั้งรีวิวหลายหมวดและรีวิวที่ให้แต่คะแนนดาว
CREATE TEMPORARY TABLE demo_review_patterns (
    sample_id INT UNSIGNED NOT NULL,
    customer_name VARCHAR(150) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    comment TEXT NULL,
    sentiment VARCHAR(8) NOT NULL,
    primary_category VARCHAR(100) NOT NULL,
    primary_sentiment VARCHAR(8) NOT NULL,
    secondary_category VARCHAR(100) DEFAULT NULL,
    secondary_sentiment VARCHAR(8) DEFAULT NULL,
    PRIMARY KEY (sample_id)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO demo_review_patterns
    (sample_id, customer_name, rating, comment, sentiment, primary_category, primary_sentiment, secondary_category, secondary_sentiment)
VALUES
    (1, 'กานต์', 5, 'อาหารสดและรสชาติอร่อยมาก', 'Positive', 'Food Quality', 'Positive', 'Taste', 'Positive'),
    (2, 'Nadia S.', 5, 'The staff were friendly and helpful.', 'Positive', 'Service', 'Positive', NULL, NULL),
    (3, 'มิน', 3, 'ร้านมีที่นั่งทั้งด้านในและด้านนอก', 'Neutral', 'Atmosphere', 'Neutral', NULL, NULL),
    (4, 'Evan T.', 2, 'The wait was long and service was slow.', 'Negative', 'Waiting Time', 'Negative', 'Service', 'Negative'),
    (5, 'ปราง', 2, 'ราคาแพงเมื่อเทียบกับปริมาณอาหาร', 'Negative', 'Price', 'Negative', NULL, NULL),
    (6, 'Maya P.', 4, 'The dining room was clean and comfortable.', 'Positive', 'Cleanliness', 'Positive', 'Atmosphere', 'Positive'),
    (7, 'นที', 3, 'อาหารอร่อย แต่รออาหารนาน', 'Neutral', 'Taste', 'Positive', 'Waiting Time', 'Negative'),
    (8, 'Leo R.', 1, 'The ingredients did not taste fresh.', 'Negative', 'Food Quality', 'Negative', NULL, NULL),
    (9, 'ฟ้า', 5, 'โต๊ะและห้องน้ำสะอาด', 'Positive', 'Cleanliness', 'Positive', NULL, NULL),
    (10, 'Amina K.', 4, 'The lunch set was good value for the price.', 'Positive', 'Price', 'Positive', NULL, NULL),
    (11, 'Miles W.', 3, 'We visited on a Wednesday evening.', 'Neutral', 'Other', 'Neutral', NULL, NULL),
    (12, 'ผู้ใช้ทดสอบ', 4, NULL, 'Positive', 'Other', 'Positive', NULL, NULL);

-- ทำซ้ำตัวอย่าง 12 แบบ 10 รอบ กระจายย้อนหลัง 120 วันและสลับสาขา
SET @demo_now_utc = UTC_TIMESTAMP();

CREATE TEMPORARY TABLE demo_review_rows
    DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
AS
SELECT
    CONCAT('demo-review-', LPAD(slots.run_number * 12 + patterns.sample_id, 3, '0')) AS review_key,
    ELT(MOD(patterns.sample_id - 1 + slots.run_number, 3) + 1, 'A', 'B', 'C') AS demo_branch_key,
    patterns.customer_name,
    patterns.rating,
    patterns.comment,
    patterns.sentiment,
    CASE WHEN patterns.comment IS NULL THEN 'Rating' ELSE 'Text' END AS sentiment_source,
    CASE WHEN MOD(slots.run_number + patterns.sample_id, 3) = 0 THEN 'Pending' ELSE 'Replied' END AS reply_status,
    DATE_SUB(@demo_now_utc, INTERVAL (slots.run_number * 12 + patterns.sample_id - 1) DAY) AS review_date,
    patterns.primary_category,
    patterns.primary_sentiment,
    patterns.secondary_category,
    patterns.secondary_sentiment
FROM demo_review_patterns AS patterns
CROSS JOIN (
    SELECT 0 AS run_number
    UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
) AS slots;

-- รหัสจำลองคงที่ จึงนำเข้าอีกครั้งได้และไม่เขียนทับรีวิวที่มีอยู่
INSERT INTO reviews (
    branch_id, google_review_id, customer_name, rating, comment,
    sentiment, sentiment_source, reply_status, review_date
)
SELECT
    branch.id, demo.review_key, demo.customer_name, demo.rating, demo.comment,
    demo.sentiment, demo.sentiment_source, demo.reply_status, demo.review_date
FROM demo_review_rows AS demo
JOIN branches AS branch
    ON branch.restaurant_id = @demo_restaurant_id
    AND branch.demo_key = demo.demo_branch_key
ON DUPLICATE KEY UPDATE id = reviews.id;

INSERT INTO review_categories (review_id, category_id, sentiment)
SELECT
    review.id,
    category.id,
    CASE
        WHEN category.category_name = demo.primary_category THEN demo.primary_sentiment
        ELSE demo.secondary_sentiment
    END
FROM demo_review_rows AS demo
JOIN reviews AS review ON review.google_review_id = demo.review_key
JOIN categories AS category
    ON category.category_name IN (demo.primary_category, demo.secondary_category)
ON DUPLICATE KEY UPDATE id = review_categories.id;

COMMIT;
DROP TEMPORARY TABLE demo_review_rows, demo_review_patterns;
