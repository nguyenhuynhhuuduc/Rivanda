-- THELIEMS BETA V0.3 — Friends, privacy, Messenger moderation and Stranger Chat.
-- Additive QA migration only; this contract stores no location data.

CREATE TABLE IF NOT EXISTS community_privacy_settings (
  user_id CHAR(36) NOT NULL,
  profile_visibility ENUM('public','members','private') NOT NULL DEFAULT 'public',
  allow_follow TINYINT(1) NOT NULL DEFAULT 1,
  allow_messages ENUM('mutual','followers','nobody') NOT NULL DEFAULT 'mutual',
  show_online TINYINT(1) NOT NULL DEFAULT 1,
  stranger_chat_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  age_verified_at TIMESTAMP(6) NULL,
  stranger_terms_version VARCHAR(32) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_community_privacy_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_community_privacy_follow CHECK (allow_follow IN (0,1)),
  CONSTRAINT chk_community_privacy_online CHECK (show_online IN (0,1)),
  CONSTRAINT chk_community_privacy_stranger CHECK (stranger_chat_opt_in IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_blocks (
  blocker_id CHAR(36) NOT NULL,
  blocked_id CHAR(36) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (blocker_id, blocked_id),
  KEY idx_community_blocks_blocked (blocked_id, blocker_id),
  CONSTRAINT fk_community_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_community_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_community_blocks_not_self CHECK (blocker_id <> blocked_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_message_reports (
  id CHAR(36) NOT NULL,
  message_id CHAR(36) NOT NULL,
  reporter_id CHAR(36) NOT NULL,
  reason VARCHAR(120) NOT NULL,
  status ENUM('open','reviewed','dismissed','actioned') NOT NULL DEFAULT 'open',
  handled_by CHAR(36) NULL,
  handled_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_community_message_report_open (message_id, reporter_id),
  KEY idx_community_message_reports_status (status, created_at),
  CONSTRAINT fk_community_message_reports_message FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_community_message_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_community_message_reports_handler FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS community_chat_rate_limits (
  user_id CHAR(36) NOT NULL,
  action_kind VARCHAR(40) NOT NULL,
  window_start TIMESTAMP(6) NOT NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, action_kind, window_start),
  KEY idx_community_chat_rate_window (action_kind, window_start),
  CONSTRAINT fk_community_chat_rate_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_community_chat_rate_hits CHECK (hits >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_sessions (
  id CHAR(36) NOT NULL,
  status ENUM('waiting','matched','ended','expired') NOT NULL DEFAULT 'waiting',
  terms_version VARCHAR(32) NOT NULL,
  expires_at TIMESTAMP(6) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  ended_at TIMESTAMP(6) NULL,
  PRIMARY KEY (id),
  KEY idx_stranger_sessions_queue (status, expires_at, created_at),
  CONSTRAINT chk_stranger_sessions_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_participants (
  session_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  alias VARCHAR(32) NOT NULL,
  joined_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  left_at TIMESTAMP(6) NULL,
  last_seen_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (session_id, user_id),
  UNIQUE KEY uq_stranger_participant_session_user (session_id, user_id),
  KEY idx_stranger_participants_user (user_id, left_at),
  CONSTRAINT fk_stranger_participants_session FOREIGN KEY (session_id) REFERENCES stranger_chat_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_participants_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_messages (
  id CHAR(36) NOT NULL,
  session_id CHAR(36) NOT NULL,
  sender_user_id CHAR(36) NOT NULL,
  body VARCHAR(2000) NOT NULL,
  moderation_action ENUM('allow','warn','block','escalate') NOT NULL DEFAULT 'allow',
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_stranger_messages_session (session_id, created_at, id),
  CONSTRAINT fk_stranger_messages_session FOREIGN KEY (session_id) REFERENCES stranger_chat_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_messages_sender FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_reports (
  id CHAR(36) NOT NULL,
  session_id CHAR(36) NOT NULL,
  message_id CHAR(36) NULL,
  reporter_user_id CHAR(36) NOT NULL,
  reason VARCHAR(120) NOT NULL,
  description VARCHAR(500) NULL,
  status ENUM('open','reviewed','dismissed','actioned') NOT NULL DEFAULT 'open',
  handled_by CHAR(36) NULL,
  handled_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_stranger_report (session_id, message_id, reporter_user_id),
  KEY idx_stranger_reports_status (status, created_at),
  CONSTRAINT fk_stranger_reports_session FOREIGN KEY (session_id) REFERENCES stranger_chat_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_reports_message FOREIGN KEY (message_id) REFERENCES stranger_chat_messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_reports_reporter FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_reports_handler FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_moderation_rules (
  id CHAR(36) NOT NULL,
  phrase VARCHAR(120) NOT NULL,
  normalized_phrase VARCHAR(120) NOT NULL,
  language_code VARCHAR(8) NOT NULL DEFAULT 'und',
  severity ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  action ENUM('warn','block','escalate') NOT NULL DEFAULT 'warn',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_stranger_rule_normalized (normalized_phrase),
  KEY idx_stranger_rules_enabled (enabled, action),
  CONSTRAINT fk_stranger_rules_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_stranger_rules_enabled CHECK (enabled IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_violations (
  id CHAR(36) NOT NULL,
  session_id CHAR(36) NOT NULL,
  message_id CHAR(36) NULL,
  user_id CHAR(36) NOT NULL,
  rule_id CHAR(36) NULL,
  action ENUM('warn','block','escalate') NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_stranger_violation_fingerprint (user_id, fingerprint),
  KEY idx_stranger_violations_user (user_id, created_at),
  CONSTRAINT fk_stranger_violations_session FOREIGN KEY (session_id) REFERENCES stranger_chat_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_violations_message FOREIGN KEY (message_id) REFERENCES stranger_chat_messages(id) ON DELETE SET NULL,
  CONSTRAINT fk_stranger_violations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_violations_rule FOREIGN KEY (rule_id) REFERENCES stranger_chat_moderation_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_penalties (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  starts_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at TIMESTAMP(6) NOT NULL,
  lifted_at TIMESTAMP(6) NULL,
  created_by CHAR(36) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_stranger_penalties_active (user_id, expires_at, lifted_at),
  CONSTRAINT fk_stranger_penalties_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_penalties_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_stranger_penalties_expiry CHECK (expires_at > starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stranger_chat_report_evidence (
  id CHAR(36) NOT NULL,
  report_id CHAR(36) NOT NULL,
  message_id CHAR(36) NULL,
  body_snapshot VARCHAR(2000) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_stranger_report_evidence (report_id, message_id),
  CONSTRAINT fk_stranger_evidence_report FOREIGN KEY (report_id) REFERENCES stranger_chat_reports(id) ON DELETE CASCADE,
  CONSTRAINT fk_stranger_evidence_message FOREIGN KEY (message_id) REFERENCES stranger_chat_messages(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
