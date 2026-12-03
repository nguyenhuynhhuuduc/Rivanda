import type { RowDataPacket } from "mysql2";
import { pool } from "./db";

const WINDOW_MINUTES = 15;
const MAX_PER_EMAIL = 5;
const MAX_PER_IP = 20;

type MemoryBucketStore = typeof globalThis & {
  __theliemsAuthRateLimits?: Map<string, number[]>;
};

const globalStore = globalThis as MemoryBucketStore;
const WINDOW_MS = WINDOW_MINUTES * 60 * 1000;

function buckets(): Map<string, number[]> {
  return (globalStore.__theliemsAuthRateLimits ??= new Map());
}

export type MemoryRateLimit = {
  ok: true;
  retryAfterSeconds: 0;
} | {
  ok: false;
  retryAfterSeconds: number;
};

/**
 * Process-local atomic reservation for operations that do not yet have a
 * persistent counter. The map is deliberately bounded and pruned on access.
 */
export function reserveMemoryRateLimit(
  operation: string,
  key: string,
  max: number,
  windowMs = WINDOW_MS,
  now = Date.now(),
): MemoryRateLimit {
  const map = buckets();
  const cutoff = now - windowMs;
  for (const [bucketKey, times] of map) {
    const kept = times.filter((time) => time > cutoff);
    if (kept.length) map.set(bucketKey, kept);
    else map.delete(bucketKey);
  }
  const bucketKey = `${operation}:${key}`;
  const times = map.get(bucketKey) ?? [];
  if (times.length >= max) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - times[0])) / 1000)),
    };
  }
  times.push(now);
  map.set(bucketKey, times);
  // A malicious stream of unique keys must not grow this process forever.
  if (map.size > 10_000) {
    const oldest = map.keys().next().value as string | undefined;
    if (oldest) map.delete(oldest);
  }
  return { ok: true, retryAfterSeconds: 0 };
}

export async function isBlocked(email: string, ip: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT SUM(email = ?) AS by_email, SUM(ip = ?) AS by_ip
       FROM login_attempts
      WHERE created_at > (NOW() - INTERVAL ${WINDOW_MINUTES} MINUTE)`,
    [email, ip]
  );
  const r = rows[0];
  return Number(r?.by_email ?? 0) >= MAX_PER_EMAIL || Number(r?.by_ip ?? 0) >= MAX_PER_IP;
}

export async function recordFailure(email: string, ip: string): Promise<void> {
  await pool.execute("INSERT INTO login_attempts (email, ip) VALUES (?, ?)", [email, ip]);
  await pool.execute("DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY)");
}

export async function clearAttempts(email: string): Promise<void> {
  await pool.execute("DELETE FROM login_attempts WHERE email = ?", [email]);
}
