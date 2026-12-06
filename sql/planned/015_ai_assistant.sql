-- THELIEMS V0.4 — AI Assistant (additive; apply only through the reviewed runner)
-- Railway use requires `scripts/migrate-ai-015.cjs --railway-check/--railway-apply` and a current backup receipt.
-- The application remains functional without these tables by using env configuration and live read-only retrieval.
CREATE TABLE ai_assistant_settings (
  singleton_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  provider VARCHAR(24) NOT NULL DEFAULT 'gemini',
  model VARCHAR(120) NOT NULL,
  greeting_vi VARCHAR(500) NULL,
  greeting_en VARCHAR(500) NULL,
  guest_daily_limit SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  member_daily_limit SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  admin_daily_limit SMALLINT UNSIGNED NULL,
  system_daily_limit INT UNSIGNED NULL DEFAULT 1000,
  updated_by CHAR(36) NULL,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ai_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_ai_settings_singleton CHECK (singleton_id=1),
  CONSTRAINT ck_ai_settings_enabled CHECK (enabled IN (0,1)),
  CONSTRAINT ck_ai_settings_system_limit CHECK (system_daily_limit IS NULL OR system_daily_limit > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_usage_buckets (
  bucket_date DATE NOT NULL,
  subject_key CHAR(64) NOT NULL,
  subject_kind ENUM('guest','member','admin','system') NOT NULL,
  request_count INT UNSIGNED NOT NULL DEFAULT 0,
  success_count INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (bucket_date, subject_key),
  CONSTRAINT ck_ai_usage_count CHECK (request_count >= 0 AND success_count >= 0 AND success_count <= request_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_feedback (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NULL,
  conversation_id CHAR(36) NULL,
  rating ENUM('helpful','not_helpful') NOT NULL,
  note VARCHAR(500) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ai_feedback_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_ai_feedback_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
