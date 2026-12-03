-- DRAFT / QA ONLY — Authentication persistence, revision 2.
-- Do NOT execute directly, via init-db, startup, or production.
-- Requires the dedicated 012 runner, isolated QA, backup and postflight.
-- MySQL 8.0.16+. Additive only; no DROP/TRUNCATE/DELETE/backfill.
-- DDL auto-commits in MySQL. A partial run is STOP-and-inspect.

-- Existing NULL values mean legacy/unknown. No verification backfill.
ALTER TABLE users
  ADD COLUMN email_verified_at DATETIME(6) NULL;

-- One active (pending) registration per normalized email is enforced by
-- uq_auth_reg_active_email. Sensitive payload is nulled at terminal states.
CREATE TABLE auth_registration_sessions (
  id                  CHAR(36)      NOT NULL,
  email               VARCHAR(255)  NOT NULL,
  active_email        VARCHAR(255)  NULL,
  first_name          VARCHAR(60)   NOT NULL,
  last_name           VARCHAR(60)   NOT NULL DEFAULT '',
  password_hash       VARCHAR(255)  NULL,
  otp_digest          BINARY(32)    NULL,
  otp_salt            BINARY(16)    NULL,
  otp_key_version     SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  otp_generation      INT UNSIGNED  NOT NULL DEFAULT 1,
  otp_issued_at       DATETIME(6)   NOT NULL,
  status              ENUM('pending','consumed','cancelled','expired') NOT NULL DEFAULT 'pending',
  delivery_status     ENUM('not_sent','sent','failed','unknown') NOT NULL DEFAULT 'not_sent',
  verify_attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  send_count          TINYINT UNSIGNED NOT NULL DEFAULT 1,
  created_at          DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  otp_expires_at      DATETIME(6)   NOT NULL,
  session_expires_at  DATETIME(6)   NOT NULL,
  next_send_at        DATETIME(6)   NOT NULL,
  consumed_at         DATETIME(6)   NULL,
  cancelled_at        DATETIME(6)   NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_auth_reg_active_email (active_email),
  KEY idx_auth_reg_email_status (email, status, created_at, id),
  KEY idx_auth_reg_expiry (status, session_expires_at, id),
  CONSTRAINT ck_auth_reg_attempts CHECK (verify_attempts <= 5),
  CONSTRAINT ck_auth_reg_sends CHECK (send_count BETWEEN 1 AND 3),
  CONSTRAINT ck_auth_reg_ttl CHECK (
    otp_expires_at > otp_issued_at
    AND otp_expires_at <= DATE_ADD(otp_issued_at, INTERVAL 5 MINUTE)
    AND session_expires_at > created_at
    AND session_expires_at <= DATE_ADD(created_at, INTERVAL 15 MINUTE)
    AND otp_expires_at <= session_expires_at
  ),
  CONSTRAINT ck_auth_reg_terminal_payload CHECK (
    (status = 'pending'
      AND active_email = email
      AND active_email IS NOT NULL
      AND password_hash IS NOT NULL
      AND otp_digest IS NOT NULL
      AND otp_salt IS NOT NULL)
    OR (status <> 'pending'
      AND active_email IS NULL
      AND password_hash IS NULL
      AND otp_digest IS NULL
      AND otp_salt IS NULL)
  ),
  CONSTRAINT ck_auth_reg_terminal_times CHECK (
    (status IN ('pending','expired') AND consumed_at IS NULL)
    OR (status = 'consumed' AND consumed_at IS NOT NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fixed-window multi-instance rate limits. key_hash is HMAC(normalized key)
-- and key_version permits rotation without reusing an unrelated secret.
CREATE TABLE auth_rate_limit_buckets (
  operation           VARCHAR(32)  NOT NULL,
  key_hash            BINARY(32)   NOT NULL,
  key_version         SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  window_start        DATETIME(6)  NOT NULL,
  window_seconds      INT UNSIGNED NOT NULL,
  hit_count           INT UNSIGNED NOT NULL DEFAULT 0,
  expires_at          DATETIME(6)  NOT NULL,
  created_at          DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at          DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (operation, key_hash, key_version, window_start),
  KEY idx_auth_rate_expiry (expires_at),
  CONSTRAINT ck_auth_rate_operation CHECK (CHAR_LENGTH(operation) BETWEEN 1 AND 32),
  CONSTRAINT ck_auth_rate_version CHECK (key_version >= 1),
  CONSTRAINT ck_auth_rate_window CHECK (window_seconds BETWEEN 1 AND 86400),
  CONSTRAINT ck_auth_rate_count CHECK (hit_count >= 0),
  CONSTRAINT ck_auth_rate_expiry CHECK (expires_at > window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Persistent one-time OAuth state. Raw state, code, token, nonce and verifier
-- never enter this table; the signed cookie retains verifier/nonce/next.
CREATE TABLE auth_oauth_flows (
  state_hash          BINARY(32) NOT NULL,
  provider            ENUM('google','facebook') NOT NULL,
  purpose             ENUM('login','link') NOT NULL,
  user_id             CHAR(36)   NULL,
  session_hash        BINARY(32) NULL,
  status              ENUM('pending','consumed','failed','expired') NOT NULL DEFAULT 'pending',
  created_at          DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at          DATETIME(6) NOT NULL,
  consumed_at         DATETIME(6) NULL,
  failed_at           DATETIME(6) NULL,
  PRIMARY KEY (state_hash),
  KEY idx_auth_oauth_expiry (status, expires_at),
  KEY idx_auth_oauth_user (user_id, created_at),
  CONSTRAINT fk_auth_oauth_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT ck_auth_oauth_binding CHECK (
    (purpose = 'login' AND user_id IS NULL AND session_hash IS NULL)
    OR (purpose = 'link' AND user_id IS NOT NULL AND session_hash IS NOT NULL)
  ),
  CONSTRAINT ck_auth_oauth_times CHECK (expires_at > created_at),
  CONSTRAINT ck_auth_oauth_terminal CHECK (
    (status = 'pending' AND consumed_at IS NULL AND failed_at IS NULL)
    OR (status = 'consumed' AND consumed_at IS NOT NULL)
    OR (status = 'failed' AND failed_at IS NOT NULL)
    OR (status = 'expired' AND consumed_at IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Marker is inserted only by the reviewed Phase 2B runner after postflight.
CREATE TABLE auth_persistence_schema_state (
  singleton_id          TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  migration_version     SMALLINT UNSIGNED NOT NULL,
  application_revision  SMALLINT UNSIGNED NOT NULL,
  completed_at          DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT ck_auth_persistence_state CHECK (
    singleton_id = 1
    AND migration_version = 12
    AND application_revision = 2
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
