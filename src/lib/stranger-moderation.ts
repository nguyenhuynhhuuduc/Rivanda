import { createHash, randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { pool } from "@/lib/db";
import { idOf } from "@/lib/discovery-community/model";

export type ModerationAction = "allow" | "warn" | "block" | "escalate";
export type ModerationResult = { action: ModerationAction; ruleId: string | null; warning?: string };

const BUILTIN_RULES: Array<{ phrase: string; action: Exclude<ModerationAction, "allow"> }> = [
  { phrase: "child porn", action: "escalate" },
  { phrase: "tre em", action: "escalate" },
  { phrase: "sex nude", action: "block" },
  { phrase: "anh nude", action: "block" },
  { phrase: "video sex", action: "block" },
  { phrase: "giet may", action: "escalate" },
  { phrase: "kill you", action: "escalate" },
  { phrase: "scam money", action: "block" },
  { phrase: "chuyen tien", action: "warn" },
  { phrase: "dm anh nude", action: "block" },
  { phrase: "dmm", action: "warn" },
];

export function normalizeStrangerText(input: string): string {
  return input
    .normalize("NFKC")
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/(.)\1{2,}/g, "$1$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function matches(text: string, phrase: string): boolean {
  const haystack = ` ${text} `;
  const needle = ` ${normalizeStrangerText(phrase)} `;
  return needle.length > 2 && haystack.includes(needle);
}

export async function moderateStrangerText(raw: string): Promise<ModerationResult> {
  const normalized = normalizeStrangerText(raw);
  if (!normalized) return { action: "allow", ruleId: null };
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, normalized_phrase, action FROM stranger_chat_moderation_rules
       WHERE enabled = 1 ORDER BY CHAR_LENGTH(normalized_phrase) DESC LIMIT 200`,
    );
    for (const row of rows) {
      if (matches(normalized, String(row.normalized_phrase))) {
        const action = row.action as Exclude<ModerationAction, "allow">;
        return { action, ruleId: String(row.id), warning: "Tin nhắn của bạn có dấu hiệu chứa nội dung không phù hợp. Vui lòng tuân thủ quy tắc cộng đồng TheLiems." };
      }
    }
  } catch {
    // Before 014 is applied, use the safe built-in baseline.
  }
  const hit = BUILTIN_RULES.find((rule) => matches(normalized, rule.phrase));
  return hit
    ? { action: hit.action, ruleId: null, warning: "Tin nhắn của bạn có dấu hiệu chứa nội dung không phù hợp. Vui lòng tuân thủ quy tắc cộng đồng TheLiems." }
    : { action: "allow", ruleId: null };
}

export function moderationFingerprint(userId: string, body: string): string {
  return createHash("sha256").update(`${idOf(userId)}:${normalizeStrangerText(body)}`).digest("hex");
}

export async function activeStrangerPenalty(userId: string): Promise<{ expiresAt: string; reason: string } | null> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT expires_at, reason FROM stranger_chat_penalties
       WHERE user_id = ? AND lifted_at IS NULL AND expires_at > CURRENT_TIMESTAMP(6)
       ORDER BY expires_at DESC LIMIT 1`, [idOf(userId)],
    );
    if (!rows[0]) return null;
    return { expiresAt: new Date(rows[0].expires_at).toISOString(), reason: String(rows[0].reason) };
  } catch {
    return null;
  }
}

export async function recordStrangerViolation(input: {
  sessionId: string;
  userId: string;
  messageId?: string | null;
  ruleId?: string | null;
  action: Exclude<ModerationAction, "allow">;
  body: string;
}): Promise<void> {
  try {
    await pool.query<ResultSetHeader>(
      `INSERT IGNORE INTO stranger_chat_violations
       (id, session_id, message_id, user_id, rule_id, action, fingerprint)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), idOf(input.sessionId), input.messageId ?? null, idOf(input.userId), input.ruleId ?? null, input.action, moderationFingerprint(input.userId, input.body)],
    );
  } catch {
    // Moderation must never turn a safe rejection into a 500 before migration readiness.
  }
}
