-- DRAFT / QA ONLY — Authentication session security, revision 1.
-- Requires migration 012 revision 2 and the dedicated QA runner.
-- Additive only; never execute through init-db or application startup.

ALTER TABLE auth_oauth_flows
  DROP CHECK ck_auth_oauth_binding,
  MODIFY COLUMN purpose ENUM('login','link','reauth') NOT NULL,
  ADD CONSTRAINT ck_auth_oauth_binding CHECK (
    (purpose = 'login' AND user_id IS NULL AND session_hash IS NULL)
    OR (purpose IN ('link','reauth') AND user_id IS NOT NULL AND session_hash IS NOT NULL)
  );

CREATE TABLE auth_session_registry (
  session_digest       BINARY(32) NOT NULL,
  user_id              CHAR(36) NOT NULL,
  auth_method          ENUM('password','google','facebook','otp','unknown') NOT NULL DEFAULT 'unknown',
  user_agent           VARCHAR(240) NULL,
  ip_hash              BINARY(32) NULL,
  created_at           DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at           DATETIME(6) NOT NULL,
  last_active_at       DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  revoked_at           DATETIME(6) NULL,
  revocation_reason    VARCHAR(40) NULL,
  PRIMARY KEY (session_digest),
  KEY idx_auth_session_user_active (user_id, revoked_at, expires_at, last_active_at),
  KEY idx_auth_session_expiry (expires_at, revoked_at),
  CONSTRAINT fk_auth_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_auth_session_times CHECK (expires_at > created_at),
  CONSTRAINT ck_auth_session_revoke CHECK ((revoked_at IS NULL AND revocation_reason IS NULL) OR (revoked_at IS NOT NULL AND revocation_reason IS NOT NULL AND CHAR_LENGTH(revocation_reason) BETWEEN 1 AND 40))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auth_reauth_grants (
  grant_digest         BINARY(32) NOT NULL,
  user_id              CHAR(36) NOT NULL,
  session_digest       BINARY(32) NOT NULL,
  purpose              ENUM('password_change','password_initialize','oauth_unlink','session_revoke') NOT NULL,
  created_at           DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at           DATETIME(6) NOT NULL,
  used_at              DATETIME(6) NULL,
  PRIMARY KEY (grant_digest),
  KEY idx_auth_reauth_user (user_id, purpose, expires_at, used_at),
  CONSTRAINT fk_auth_reauth_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_auth_reauth_session FOREIGN KEY (session_digest) REFERENCES auth_session_registry(session_digest) ON DELETE CASCADE,
  CONSTRAINT ck_auth_reauth_times CHECK (expires_at > created_at),
  CONSTRAINT ck_auth_reauth_used CHECK (used_at IS NULL OR used_at >= created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auth_session_security_schema_state (
  singleton_id         TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  migration_version    SMALLINT UNSIGNED NOT NULL,
  application_revision SMALLINT UNSIGNED NOT NULL,
  completed_at         DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT ck_auth_session_security_state CHECK (singleton_id = 1 AND migration_version = 13 AND application_revision = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
