import { createHash } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import type { AiRole } from "./config";

export type AiQuotaLimits = {
  guest: number | null;
  member: number | null;
  admin: number | null;
  system: number | null;
};
type Bucket = { day: string; attempts: number; successes: number };
const buckets = new Map<string, Bucket>();
const systemBuckets = new Map<string, Bucket>();
let persistentReady: boolean | null = null;
let persistentFailure = false;
let persistentRetryAt = 0;
const PERSISTENT_RETRY_MS = 5_000;
const ATTEMPT_MULTIPLIER = 2;

function finiteLimit(value: number | null): number | null {
  return value && value > 0 ? Math.floor(value) : null;
}

async function hasPersistentTable(): Promise<boolean> {
  if (persistentReady !== null) return persistentReady;
  if (persistentFailure && Date.now() < persistentRetryAt) return false;
  try {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_usage_buckets' AND COLUMN_NAME='success_count' LIMIT 1");
    persistentReady = rows.length > 0;
    persistentFailure = false;
    persistentRetryAt = 0;
  } catch (error) {
    // A transient startup/database error must not poison the process forever,
    // but quota remains fail-closed until a later health check succeeds.
    persistentReady = null;
    persistentFailure = true;
    persistentRetryAt = Date.now() + PERSISTENT_RETRY_MS;
    const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "UNKNOWN";
    console.warn(`[ai-quota] persistent_check_failed code=${code} retryMs=${PERSISTENT_RETRY_MS}`);
  }
  return persistentReady === true;
}

function roleOf(value: AiRole | boolean): AiRole { return typeof value === "boolean" ? (value ? "member" : "guest") : value; }
function personalLimit(role: AiRole, limits: AiQuotaLimits): number | null { return finiteLimit(limits[role]); }
function newBucket(day: string): Bucket { return { day, attempts: 0, successes: 0 }; }

type QuotaResult = { ok: boolean; remaining: number | null; reason?: "personal" | "system" };

function reserveMemory(key: string, roleInput: AiRole | boolean, limits: AiQuotaLimits): QuotaResult {
  const role = roleOf(roleInput);
  const day = new Date().toISOString().slice(0, 10);
  const systemLimit = finiteLimit(limits.system);
  const subjectLimit = personalLimit(role, limits);
  const system = systemBuckets.get(day)?.day === day ? systemBuckets.get(day)! : newBucket(day);
  if (systemLimit !== null && (system.successes >= systemLimit || system.attempts >= systemLimit * ATTEMPT_MULTIPLIER)) return { ok: false, remaining: 0, reason: "system" };
  const subject = buckets.get(key)?.day === day ? buckets.get(key)! : newBucket(day);
  if (subjectLimit !== null && (subject.successes >= subjectLimit || subject.attempts >= subjectLimit * ATTEMPT_MULTIPLIER)) return { ok: false, remaining: 0, reason: "personal" };
  system.attempts += 1;
  systemBuckets.set(day, system);
  subject.attempts += 1;
  buckets.set(key, subject);
  return { ok: true, remaining: subjectLimit === null ? null : Math.max(0, subjectLimit - subject.successes) };
}

function recordMemorySuccess(key: string, roleInput: AiRole | boolean, limits: AiQuotaLimits): number | null {
  const role = roleOf(roleInput);
  const day = new Date().toISOString().slice(0, 10);
  const subjectLimit = personalLimit(role, limits);
  const subject = buckets.get(key)?.day === day ? buckets.get(key)! : newBucket(day);
  subject.successes += 1;
  buckets.set(key, subject);
  const system = systemBuckets.get(day)?.day === day ? systemBuckets.get(day)! : newBucket(day);
  system.successes += 1;
  systemBuckets.set(day, system);
  return subjectLimit === null ? null : Math.max(0, subjectLimit - Math.min(subjectLimit, subject.successes));
}

async function lockBucket(
  connection: import("mysql2/promise").PoolConnection,
  day: string,
  subjectKey: string,
  kind: "guest" | "member" | "admin" | "system",
): Promise<{ attempts: number; successes: number }> {
  await connection.execute(
    `INSERT IGNORE INTO ai_usage_buckets (bucket_date, subject_key, subject_kind, request_count, success_count)
     VALUES (?, ?, ?, 0, 0)`,
    [day, subjectKey, kind],
  );
  const [rows] = await connection.query<RowDataPacket[]>(
    "SELECT request_count, success_count FROM ai_usage_buckets WHERE bucket_date=? AND subject_key=? FOR UPDATE",
    [day, subjectKey],
  );
  return {
    attempts: Number(rows[0]?.request_count ?? 0),
    successes: Number(rows[0]?.success_count ?? 0),
  };
}

export async function reserveAiRequest(key: string, roleInput: AiRole | boolean, limits: AiQuotaLimits): Promise<QuotaResult> {
  const role = roleOf(roleInput);
  const subjectLimit = personalLimit(role, limits);
  const systemLimit = finiteLimit(limits.system);
  if (!(await hasPersistentTable())) {
    // A persistence read failure must fail closed; only an intentionally absent table may use memory fallback.
    if (persistentFailure) return { ok: false, remaining: 0, reason: "system" };
    return reserveMemory(key, role, limits);
  }
  const day = new Date().toISOString().slice(0, 10);
  const subjectKey = createHash("sha256").update(key).digest("hex");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Lock system bucket before subject bucket in a consistent order to avoid deadlocks.
    const systemRow = systemLimit !== null ? await lockBucket(connection, day, "__system__", "system") : null;
    const subjectRow = subjectLimit !== null ? await lockBucket(connection, day, subjectKey, role) : null;
    if (systemLimit !== null && systemRow && (systemRow.successes >= systemLimit || systemRow.attempts >= systemLimit * ATTEMPT_MULTIPLIER)) {
      await connection.commit();
      return { ok: false, remaining: 0, reason: "system" };
    }
    if (subjectLimit !== null && subjectRow && (subjectRow.successes >= subjectLimit || subjectRow.attempts >= subjectLimit * ATTEMPT_MULTIPLIER)) {
      await connection.commit();
      return { ok: false, remaining: 0, reason: "personal" };
    }
    if (systemLimit !== null) {
      await connection.execute("UPDATE ai_usage_buckets SET request_count = request_count + 1 WHERE bucket_date=? AND subject_key='__system__'", [day]);
    }
    if (subjectLimit !== null) {
      await connection.execute("UPDATE ai_usage_buckets SET request_count = request_count + 1 WHERE bucket_date=? AND subject_key=?", [day, subjectKey]);
    }
    await connection.commit();
    return { ok: true, remaining: subjectLimit === null ? null : Math.max(0, subjectLimit - (subjectRow?.successes ?? 0)) };
  } catch {
    await connection.rollback().catch(() => {});
    return { ok: false, remaining: 0, reason: "system" };
  } finally { connection.release(); }
}

export async function recordAiSuccess(key: string, roleInput: AiRole | boolean, limits: AiQuotaLimits): Promise<number | null> {
  const role = roleOf(roleInput);
  const subjectLimit = personalLimit(role, limits);
  const systemLimit = finiteLimit(limits.system);
  if (!(await hasPersistentTable())) return recordMemorySuccess(key, role, limits);
  const day = new Date().toISOString().slice(0, 10);
  const subjectKey = createHash("sha256").update(key).digest("hex");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (subjectLimit !== null) await connection.execute("UPDATE ai_usage_buckets SET success_count=IF(success_count < ?, success_count+1, success_count) WHERE bucket_date=? AND subject_key=?", [subjectLimit, day, subjectKey]);
    if (systemLimit !== null) await connection.execute("UPDATE ai_usage_buckets SET success_count=IF(success_count < ?, success_count+1, success_count) WHERE bucket_date=? AND subject_key='__system__'", [systemLimit, day]);
    const [rows] = subjectLimit !== null
      ? await connection.query<RowDataPacket[]>("SELECT success_count FROM ai_usage_buckets WHERE bucket_date=? AND subject_key=? FOR UPDATE", [day, subjectKey])
      : [[] as RowDataPacket[]];
    const successes = Number(rows[0]?.success_count ?? 0);
    await connection.commit();
    return subjectLimit === null ? null : Math.max(0, subjectLimit - successes);
  } catch {
    await connection.rollback().catch(() => {});
    return 0;
  } finally { connection.release(); }
}
