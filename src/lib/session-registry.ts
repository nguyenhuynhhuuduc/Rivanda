import { createHash, createHmac, randomBytes } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { pool } from "./db";
import { runtimeCookieName } from "./runtime";

export type SessionAuthMethod = "password" | "google" | "facebook" | "otp" | "unknown";
export const REAUTH_COOKIE = runtimeCookieName("auth_reauth_grant");
export type SessionRecord = {
  digest: string;
  createdAt: Date;
  expiresAt: Date;
  lastActiveAt: Date;
  revokedAt: Date | null;
  revocationReason: string | null;
  authMethod: SessionAuthMethod;
  userAgent: string | null;
  isCurrent: boolean;
};

export function sessionRegistryEnabled(): boolean {
  return (process.env.AUTH_SESSION_REGISTRY ?? "disabled").trim().toLowerCase() === "mysql"
    && (process.env.AUTH_PERSISTENCE ?? "disabled").trim().toLowerCase() === "mysql";
}

function digest(raw: string): Buffer { return createHash("sha256").update(raw, "utf8").digest(); }
function ipDigest(value: string | null): Buffer | null {
  if (!value) return null;
  const secret = process.env.SESSION_SECRET;
  return secret ? createHmac("sha256", secret).update(`session-ip\0${value}`).digest() : null;
}
function ensureRaw(value: string): void { if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error("SESSION_ID_INVALID"); }
function dbError(error: unknown): never { throw new Error((error as { code?: string })?.code === "ER_NO_SUCH_TABLE" ? "SESSION_REGISTRY_SCHEMA_REQUIRED" : "SESSION_REGISTRY_UNAVAILABLE"); }

async function assertReady(connection: Pick<PoolConnection, "execute"> = pool): Promise<void> {
  try {
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT migration_version, application_revision FROM auth_session_security_schema_state WHERE singleton_id=1");
    if (Number(rows[0]?.migration_version) !== 13 || Number(rows[0]?.application_revision) !== 1) throw new Error("SESSION_REGISTRY_SCHEMA_REQUIRED");
  } catch (error) { if ((error as Error).message === "SESSION_REGISTRY_SCHEMA_REQUIRED") throw error; dbError(error); }
}

export function newSessionId(): string { return randomBytes(32).toString("base64url"); }

export async function createSessionRecord(input: { sessionId: string; userId: string; expiresAt: Date; authMethod?: SessionAuthMethod; userAgent?: string | null; ip?: string | null; credentialStamp: string }): Promise<void> {
  ensureRaw(input.sessionId);
  try {
    await assertReady();
    await pool.execute(
      `INSERT INTO auth_session_registry (session_digest,user_id,auth_method,user_agent,ip_hash,created_at,expires_at,last_active_at)
       VALUES (?,?,?,?,?,CURRENT_TIMESTAMP(6),?,CURRENT_TIMESTAMP(6))`,
      [digest(input.sessionId), input.userId, input.authMethod ?? "unknown", (input.userAgent ?? "").slice(0, 240) || null, ipDigest(input.ip ?? null), input.expiresAt],
    );
  } catch (error) { if ((error as Error).message.startsWith("SESSION_REGISTRY_")) throw error; dbError(error); }
}

export async function validateSessionRecord(sessionId: string, userId: string): Promise<boolean> {
  ensureRaw(sessionId);
  try {
    await assertReady();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT session_digest FROM auth_session_registry
        WHERE session_digest=? AND user_id=? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP(6) LIMIT 1`,
      [digest(sessionId), userId],
    );
    if (!rows[0]) return false;
    await pool.execute(
      `UPDATE auth_session_registry SET last_active_at=CURRENT_TIMESTAMP(6)
        WHERE session_digest=? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP(6)
          AND last_active_at < DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 5 MINUTE)`,
      [digest(sessionId)],
    );
    return true;
  } catch (error) { if ((error as Error).message.startsWith("SESSION_REGISTRY_")) throw error; dbError(error); }
}

export async function revokeSession(sessionId: string, userId: string, reason = "user_revoked"): Promise<boolean> {
  ensureRaw(sessionId);
  const [result] = await pool.execute<any>(
    `UPDATE auth_session_registry SET revoked_at=CURRENT_TIMESTAMP(6), revocation_reason=?
      WHERE session_digest=? AND user_id=? AND revoked_at IS NULL`, [reason.slice(0, 40), digest(sessionId), userId],
  );
  return Number(result.affectedRows) === 1;
}

export async function revokeSessionDigest(digestHex: string, userId: string, reason = "user_revoked"): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/i.test(digestHex)) return false;
  const [result] = await pool.execute<any>(
    `UPDATE auth_session_registry SET revoked_at=CURRENT_TIMESTAMP(6), revocation_reason=?
      WHERE session_digest=UNHEX(?) AND user_id=? AND revoked_at IS NULL`, [reason.slice(0, 40), digestHex, userId],
  );
  return Number(result.affectedRows) === 1;
}

export async function revokeAllSessions(userId: string, reason: string, exceptSessionId?: string): Promise<number> {
  const args: any[] = [reason.slice(0, 40), userId];
  let except = "";
  if (exceptSessionId) { ensureRaw(exceptSessionId); except = " AND session_digest<>?"; args.push(digest(exceptSessionId)); }
  const [result] = await pool.execute<any>(
    `UPDATE auth_session_registry SET revoked_at=CURRENT_TIMESTAMP(6), revocation_reason=?
      WHERE user_id=? AND revoked_at IS NULL${except}`, args,
  );
  return Number(result.affectedRows);
}

export async function revokeAllSessionsOnConnection(connection: Pick<PoolConnection, "execute">, userId: string, reason: string): Promise<number> {
  if (!sessionRegistryEnabled()) return 0;
  try { await assertReady(connection); } catch (error) { throw error; }
  const [result] = await connection.execute<any>(
    "UPDATE auth_session_registry SET revoked_at=CURRENT_TIMESTAMP(6), revocation_reason=? WHERE user_id=? AND revoked_at IS NULL",
    [reason.slice(0, 40), userId],
  );
  return Number(result.affectedRows ?? 0);
}

export async function listSessions(userId: string, currentSessionId?: string): Promise<SessionRecord[]> {
  const current = currentSessionId ? digest(currentSessionId).toString("hex") : "";
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT HEX(session_digest) digest,created_at,expires_at,last_active_at,revoked_at,revocation_reason,auth_method,user_agent
       FROM auth_session_registry WHERE user_id=? ORDER BY last_active_at DESC LIMIT 100`, [userId],
  );
  return rows.map(row => ({ digest: String(row.digest).toLowerCase(), createdAt: row.created_at, expiresAt: row.expires_at, lastActiveAt: row.last_active_at, revokedAt: row.revoked_at ?? null, revocationReason: row.revocation_reason ?? null, authMethod: row.auth_method, userAgent: row.user_agent ?? null, isCurrent: String(row.digest).toLowerCase() === current }));
}

export async function cleanupExpiredSessions(limit = 200): Promise<number> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("SESSION_CLEANUP_LIMIT_INVALID");
  const [result] = await pool.execute<any>("DELETE FROM auth_session_registry WHERE expires_at<CURRENT_TIMESTAMP(6) OR (revoked_at IS NOT NULL AND revoked_at < DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 90 DAY)) LIMIT ?", [limit]);
  return Number(result.affectedRows ?? 0);
}

export type ReauthPurpose = "password_change" | "password_initialize" | "oauth_unlink" | "session_revoke";
export async function issueReauthGrant(userId: string, sessionId: string, purpose: ReauthPurpose, ttlMs = 5 * 60 * 1000): Promise<string> {
  ensureRaw(sessionId); if (ttlMs < 1 || ttlMs > 5 * 60 * 1000) throw new Error("REAUTH_TTL_INVALID");
  const raw = randomBytes(32).toString("base64url");
  await assertReady();
  await pool.execute(
    `INSERT INTO auth_reauth_grants (grant_digest,user_id,session_digest,purpose,expires_at) VALUES (?,?,?,?,?)`,
    [digest(raw), userId, digest(sessionId), purpose, new Date(Date.now() + ttlMs)],
  );
  return raw;
}
export async function consumeReauthGrant(raw: string, userId: string, sessionId: string, purpose: ReauthPurpose): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return false; ensureRaw(sessionId);
  const [result] = await pool.execute<any>(
    `UPDATE auth_reauth_grants SET used_at=CURRENT_TIMESTAMP(6)
      WHERE grant_digest=? AND user_id=? AND session_digest=? AND purpose=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP(6)`,
    [digest(raw), userId, digest(sessionId), purpose],
  );
  return Number(result.affectedRows) === 1;
}

export async function schemaReady(): Promise<boolean> { if (!sessionRegistryEnabled()) return false; try { await assertReady(); return true; } catch { return false; } }
