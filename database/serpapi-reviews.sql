-- ใช้กับฐานข้อมูลของโปรเจกต์หลังยืนยันสิทธิ์จัดเก็บรีวิวจาก SerpApi
CREATE TABLE IF NOT EXISTS serpapi_review_sets (
    branch_id VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    summary JSON NOT NULL,
    PRIMARY KEY (branch_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- บันทึกการยืนยันเพดานของผู้ดูแลแยกจากสิทธิ์แสดงและจัดเก็บใน .env
CREATE TABLE IF NOT EXISTS serpapi_sync_settings (
    id TINYINT UNSIGNED NOT NULL,
    enabled BOOLEAN NOT NULL,
    initial_request_limit SMALLINT UNSIGNED NOT NULL,
    daily_request_limit SMALLINT UNSIGNED NOT NULL,
    approved_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS serpapi_sync_branches (
    branch_id VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    checkpoint JSON NOT NULL,
    PRIMARY KEY (branch_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS serpapi_sync_runs (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    branch_id VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    mode VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    started_at DATETIME(3) NOT NULL,
    finished_at DATETIME(3) DEFAULT NULL,
    summary JSON NOT NULL,
    PRIMARY KEY (id),
    KEY idx_serpapi_sync_runs_branch (branch_id, started_at),
    KEY idx_serpapi_sync_runs_started (started_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS serpapi_reviews (
    branch_id VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    review_id VARBINARY(1020) NOT NULL,
    last_seen_run CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    review_position INT UNSIGNED NOT NULL,
    review_data JSON NOT NULL,
    PRIMARY KEY (branch_id, review_id),
    KEY idx_serpapi_last_run (branch_id, last_seen_run, review_position)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
