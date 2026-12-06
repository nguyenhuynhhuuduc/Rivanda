-- THELIEMS V0.5 Messenger enhancements (additive; QA only until explicitly approved)
ALTER TABLE messages
  ADD COLUMN reply_to_message_id CHAR(36) NULL,
  ADD KEY idx_messages_reply_to (reply_to_message_id),
  ADD CONSTRAINT fk_messages_reply_to FOREIGN KEY (reply_to_message_id) REFERENCES messages(id) ON DELETE SET NULL;

CREATE TABLE conversation_hidden (
  conversation_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  hidden_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (conversation_id, user_id),
  CONSTRAINT fk_conversation_hidden_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_conversation_hidden_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE message_requests (
  id CHAR(36) NOT NULL PRIMARY KEY,
  sender_id CHAR(36) NOT NULL,
  recipient_id CHAR(36) NOT NULL,
  conversation_id CHAR(36) NULL,
  status ENUM('pending','accepted','declined','blocked') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  responded_at TIMESTAMP(6) NULL,
  CONSTRAINT uq_message_requests_pair UNIQUE (sender_id, recipient_id),
  CONSTRAINT fk_message_requests_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_message_requests_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_message_requests_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
  CONSTRAINT ck_message_requests_not_self CHECK (sender_id <> recipient_id),
  KEY idx_message_requests_recipient_status (recipient_id, status, created_at),
  KEY idx_message_requests_sender_status (sender_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
