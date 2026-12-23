import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { pool } from "@/lib/db";
import { idOf } from "@/lib/discovery-community/model";

export type ModerationAction = "allow" | "warn" | "block" | "escalate";
export type ModerationResult = { action: ModerationAction; ruleId: string | null; warning?: string };

export const STRANGER_REPORT_REASONS = [
  "Quấy rối",
  "Đe dọa",
  "Spam hoặc lừa đảo",
  "Nội dung tình dục không phù hợp",
  "Xâm phạm quyền riêng tư",
  "Lý do khác",
] as const;

export function isAllowedStrangerReportReason(reason: string): boolean {
  return (STRANGER_REPORT_REASONS as readonly string[]).includes(reason);
}

const ACTION_SEVERITY: Record<ModerationAction, number> = {
  allow: 0,
  warn: 1,
  block: 2,
  escalate: 3,
};

const MODERATION_WARNING_TEXT =
  "Tin nhắn của bạn có dấu hiệu chứa nội dung không phù hợp. Vui lòng tuân thủ quy tắc cộng đồng TheLiems.";

const CONFIRMATION_TTL_MS = 2 * 60 * 1000;
const MAX_CONSUMED_TOKENS = 5000;
const EPHEMERAL_FALLBACK_SECRET = randomBytes(32).toString("hex");
const consumedConfirmationTokens = new Map<string, number>();

function confirmationSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

function confirmationContentHash(text: string): string {
  return createHash("sha256")
    .update(`${text.trim()}\u001f${normalizeStrangerText(text)}`)
    .digest("hex");
}

function pruneConsumedTokens(now: number): void {
  for (const [jti, exp] of consumedConfirmationTokens) {
    if (exp <= now) consumedConfirmationTokens.delete(jti);
  }
  if (consumedConfirmationTokens.size > MAX_CONSUMED_TOKENS) {
    const excess = consumedConfirmationTokens.size - MAX_CONSUMED_TOKENS;
    let removed = 0;
    for (const jti of consumedConfirmationTokens.keys()) {
      consumedConfirmationTokens.delete(jti);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function issueWarnConfirmationToken(input: {
  userId: string;
  sessionId: string;
  text: string;
  ttlMs?: number;
  now?: number;
}): string {
  const now = input.now ?? Date.now();
  const ttlMs = input.ttlMs ?? CONFIRMATION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      a: "warn",
      u: idOf(input.userId),
      s: idOf(input.sessionId),
      h: confirmationContentHash(input.text),
      jti: randomUUID(),
      exp: now + ttlMs,
    }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", confirmationSecret())
    .update(`stranger-warn:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function consumeWarnConfirmationToken(input: {
  token: string;
  userId: string;
  sessionId: string;
  text: string;
  now?: number;
}): boolean {
  const now = input.now ?? Date.now();
  pruneConsumedTokens(now);
  if (typeof input.token !== "string" || input.token.length < 32 || input.token.length > 1024) return false;
  const dot = input.token.indexOf(".");
  if (dot <= 0 || dot !== input.token.lastIndexOf(".")) return false;
  const payload = input.token.slice(0, dot);
  const sig = input.token.slice(dot + 1);
  if (!payload || !sig) return false;

  const expectedSig = createHmac("sha256", confirmationSecret())
    .update(`stranger-warn:${payload}`)
    .digest("base64url");
  const actualBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return false;

  let parsed: { v?: unknown; a?: unknown; u?: unknown; s?: unknown; h?: unknown; jti?: unknown; exp?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof parsed;
  } catch {
    return false;
  }

  let normalizedUserId: string;
  let normalizedSessionId: string;
  try {
    normalizedUserId = idOf(input.userId);
    normalizedSessionId = idOf(input.sessionId);
  } catch {
    return false;
  }

  if (
    parsed.v !== 1 ||
    parsed.a !== "warn" ||
    parsed.u !== normalizedUserId ||
    parsed.s !== normalizedSessionId ||
    parsed.h !== confirmationContentHash(input.text) ||
    typeof parsed.jti !== "string" ||
    parsed.jti.length < 16 ||
    typeof parsed.exp !== "number" ||
    !Number.isFinite(parsed.exp) ||
    parsed.exp <= now ||
    parsed.exp > now + CONFIRMATION_TTL_MS + 60_000
  ) {
    return false;
  }

  if (consumedConfirmationTokens.has(parsed.jti)) return false;
  consumedConfirmationTokens.set(parsed.jti, parsed.exp);
  return true;
}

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
  let strictest: ModerationResult = { action: "allow", ruleId: null };
  const consider = (action: Exclude<ModerationAction, "allow">, ruleId: string | null) => {
    if (ACTION_SEVERITY[action] > ACTION_SEVERITY[strictest.action]) {
      strictest = { action, ruleId, warning: MODERATION_WARNING_TEXT };
    }
  };
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, normalized_phrase, action FROM stranger_chat_moderation_rules
       WHERE enabled = 1 ORDER BY CHAR_LENGTH(normalized_phrase) DESC LIMIT 200`,
    );
    for (const row of rows) {
      const action = String(row.action);
      if ((action === "warn" || action === "block" || action === "escalate") && matches(normalized, String(row.normalized_phrase))) {
        consider(action, String(row.id));
      }
    }
  } catch {
    // Before 014 is applied, use the safe built-in baseline.
  }
  for (const rule of BUILTIN_RULES) {
    if (matches(normalized, rule.phrase)) {
      consider(rule.action, null);
    }
  }
  return strictest;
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
