-- โครงสร้างฐานข้อมูลสำหรับต้นแบบ Al Saray
-- ข้อมูลจำลองจัดเก็บได้ ส่วนข้อมูล Google จริงต้องตรวจนโยบายการเก็บและการใช้งานก่อน

CREATE DATABASE IF NOT EXISTS restaurant_review_db
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE restaurant_review_db;

CREATE TABLE IF NOT EXISTS restaurants (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_restaurants_name (name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branches (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    restaurant_id INT UNSIGNED NOT NULL,
    branch_name VARCHAR(100) NOT NULL,
    google_location_id VARCHAR(255) COLLATE utf8mb4_bin DEFAULT NULL,
    address VARCHAR(255) DEFAULT NULL,
    -- รหัสสาขาจำลองคงเดิมเมื่อแก้ชื่อที่แสดง
    demo_key VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_branches_restaurant_name (restaurant_id, branch_name),
    UNIQUE KEY uq_branches_google_location (google_location_id),
    UNIQUE KEY uq_branches_restaurant_demo_key (restaurant_id, demo_key),
    CONSTRAINT fk_branches_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    branch_id INT UNSIGNED NOT NULL,
    -- ข้อมูลจำลองใช้รหัส demo-review-* ซึ่งแยกจากรหัสที่ได้รับจาก Google
    google_review_id VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    customer_name VARCHAR(150) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    comment TEXT NULL,
    sentiment ENUM('Positive', 'Neutral', 'Negative') NOT NULL,
    sentiment_source ENUM('Text', 'Rating') NOT NULL,
    reply_status ENUM('Pending', 'Replied') NOT NULL DEFAULT 'Pending',
    -- บันทึกเวลารีวิวและเวลาแก้ไขเป็น UTC
    review_date DATETIME NOT NULL,
    google_updated_at DATETIME DEFAULT NULL,
    synced_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_reviews_google_review_id (google_review_id),
    KEY idx_reviews_date (review_date),
    KEY idx_reviews_branch_date (branch_id, review_date),
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT fk_reviews_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    category_name VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_name (category_name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- รีวิวหนึ่งรายการอยู่ได้หลายหมวด และแต่ละหมวดมีความรู้สึกของตัวเอง
CREATE TABLE IF NOT EXISTS review_categories (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    review_id INT UNSIGNED NOT NULL,
    category_id INT UNSIGNED NOT NULL,
    sentiment ENUM('Positive', 'Neutral', 'Negative') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_review_categories_pair (review_id, category_id),
    KEY idx_review_categories_category (category_id),
    CONSTRAINT fk_review_categories_review
        FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE,
    CONSTRAINT fk_review_categories_category
        FOREIGN KEY (category_id) REFERENCES categories (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_logs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    sync_type ENUM('Manual', 'Scheduled', 'Catch-up') NOT NULL,
    status ENUM('Running', 'Success', 'Failed') NOT NULL DEFAULT 'Running',
    total_fetched INT UNSIGNED NOT NULL DEFAULT 0,
    inserted_count INT UNSIGNED NOT NULL DEFAULT 0,
    updated_count INT UNSIGNED NOT NULL DEFAULT 0,
    error_message TEXT NULL,
    -- เวลารันซิงก์เป็น UTC โดยเวลาสิ้นสุดยังว่างได้ระหว่างกำลังทำงาน
    started_at DATETIME NOT NULL,
    finished_at DATETIME DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_sync_logs_started_at (started_at),
    CONSTRAINT chk_sync_logs_times CHECK (finished_at IS NULL OR finished_at >= started_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
