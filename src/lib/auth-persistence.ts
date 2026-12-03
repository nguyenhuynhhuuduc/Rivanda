import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { pool } from "./db";
import { allocateVirtualIp } from "./cyber-ip";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const REGISTRATION_SESSION_TTL_MS = 15 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_OTP_SENDS = 3;
export const MAX_OTP_ATTEMPTS = 5;

type BucketRequest = {
  operation: string;
  key: string;
  limit: number;
  windowSeconds: number;
};

export class PersistentRateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("AUTH_RATE_LIMITED");
    this.name = "PersistentRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class PersistentRegistrationError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;
  constructor(code: string, retryAfterSeconds?: number) {
    super(code);
    this.name = "PersistentRegistrationError";
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function authPersistenceEnabled(): boolean {
  return (process.env.AUTH_PERSISTENCE ?? "disabled").trim().toLowerCase() === "mysql";
}

function secret(name: string): Buffer {
  const value = (process.env[name] ?? "").trim();
  if (value.length < 32 || /^(change|replace|example|placeholder|default)/i.test(value)) {
    throw new Error(`${name}_MISSING_OR_WEAK`);
  }
  return Buffer.from(value, "utf8");
}

function keyVersion(name: string): number {
  const value = Number(process.env[name] ?? "1");
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`${name}_INVALID`);
  return value;
}

export function normalizeAuthEmail(value: unknown): string {
  return String(value ?? "").trim().slice(0, 255).toLowerCase();
}

function otpSecret(version: number): Buffer {
  const configured = process.env[`AUTH_OTP_HMAC_SECRET_V${version}`];
  return configured ? secret(`AUTH_OTP_HMAC_SECRET_V${version}`) : secret("AUTH_OTP_HMAC_SECRET");
}

function otpDigest(sessionId: string, email: string, salt: Buffer, generation: number, otp: string, version: number): Buffer {
  const canonical = `theliems/register-otp/v${version}\0${sessionId}\0${email}\0${generation}\0${salt.toString("hex")}\0${otp}`;
  return createHmac("sha256", otpSecret(version)).update(canonical, "utf8").digest();
}

function rateKeyHash(operation: string, key: string, version: number): Buffer {
  const canonical = `theliems/rate-limit/v${version}\0${operation}\0${key}`;
  return createHmac("sha256", secret("AUTH_RATE_LIMIT_HMAC_SECRET")).update(canonical, "utf8").digest();
}

function fixedWindow(now: number, windowSeconds: number): { start: Date; expires: Date; retryAfterSeconds: number } {
  const size = windowSeconds * 1000;
  const startMs = Math.floor(now / size) * size;
  const expiresMs = startMs + size;
  return { start: new Date(startMs), expires: new Date(expiresMs), retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - now) / 1000)) };
}

function duplicate(error: unknown): boolean {
  return (error as { code?: string })?.code === "ER_DUP_ENTRY";
}

function dateMs(value: unknown): number {
  return value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
}

async function reserveBuckets(requests: BucketRequest[], now = Date.now()): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await reserveBucketsOnce(requests, now);
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (attempt >= 2 || !["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(code ?? "")) throw error;
      await new Promise(resolve => setTimeout(resolve, 15 * (attempt + 1)));
    }
  }
}

async function reserveBucketsOnce(requests: BucketRequest[], now = Date.now()): Promise<void> {
  if (!requests.length) return;
  const version = keyVersion("AUTH_RATE_LIMIT_HMAC_KEY_VERSION");
  const ordered = [...requests].sort((a, b) => `${a.operation}:${a.key}`.localeCompare(`${b.operation}:${b.key}`));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const request of ordered) {
      if (!Number.isInteger(request.limit) || request.limit < 1 || !Number.isInteger(request.windowSeconds) || request.windowSeconds < 1) {
        throw new Error("AUTH_RATE_LIMIT_CONFIG_INVALID");
      }
      const keyHash = rateKeyHash(request.operation, request.key, version);
      const window = fixedWindow(now, request.windowSeconds);
      await connection.execute(
        `INSERT INTO auth_rate_limit_buckets
           (operation,key_hash,key_version,window_start,window_seconds,hit_count,expires_at)
         VALUES (?,?,?,?,?,0,?)
         ON DUPLICATE KEY UPDATE window_seconds=VALUES(window_seconds), expires_at=VALUES(expires_at), updated_at=CURRENT_TIMESTAMP(6)`,
        [request.operation, keyHash, version, window.start, request.windowSeconds, window.expires],
      );
      const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT hit_count FROM auth_rate_limit_buckets
          WHERE operation=? AND key_hash=? AND key_version=? AND window_start=?
          FOR UPDATE`,
        [request.operation, keyHash, version, window.start],
      );
      const hitCount = Number(rows[0]?.hit_count ?? 0);
      if (hitCount >= request.limit) throw new PersistentRateLimitError(window.retryAfterSeconds);
      await connection.execute(
        `UPDATE auth_rate_limit_buckets SET hit_count=hit_count+1, updated_at=CURRENT_TIMESTAMP(6)
          WHERE operation=? AND key_hash=? AND key_version=? AND window_start=?`,
        [request.operation, keyHash, version, window.start],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function reservePersistentRateLimit(requests: BucketRequest[]): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number } | { ok: false; unavailable: true }> {
  try {
    await reserveBuckets(requests);
    return { ok: true };
  } catch (error) {
    if (error instanceof PersistentRateLimitError) return { ok: false, retryAfterSeconds: error.retryAfterSeconds };
    return { ok: false, unavailable: true };
  }
}

export async function isPersistentLoginBlocked(emailInput: string, ipInput: string): Promise<boolean> {
  const email = normalizeAuthEmail(emailInput);
  const ip = ipInput || "unknown";
  const version = keyVersion("AUTH_RATE_LIMIT_HMAC_KEY_VERSION");
  const emailHash = rateKeyHash("login-failure-email", email, version);
  const ipHash = rateKeyHash("login-failure-ip", ip, version);
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT operation, hit_count FROM auth_rate_limit_buckets
      WHERE key_version=? AND window_start >= DATE_SUB(NOW(6), INTERVAL 15 MINUTE)
        AND ((operation='login-failure-email' AND key_hash=?) OR (operation='login-failure-ip' AND key_hash=?))`,
    [version, emailHash, ipHash],
  );
  return rows.some((row) => (row.operation === "login-failure-email" && Number(row.hit_count) >= 5) || (row.operation === "login-failure-ip" && Number(row.hit_count) >= 20));
}

export async function recordPersistentLoginFailure(emailInput: string, ipInput: string): Promise<{ blocked: boolean; unavailable?: boolean }> {
  try {
    await reserveBuckets([
      { operation: "login-failure-email", key: normalizeAuthEmail(emailInput), limit: 5, windowSeconds: 900 },
      { operation: "login-failure-ip", key: ipInput || "unknown", limit: 20, windowSeconds: 900 },
    ]);
    return { blocked: false };
  } catch (error) {
    if (error instanceof PersistentRateLimitError) return { blocked: true };
    return { blocked: true, unavailable: true };
  }
}

export async function clearPersistentLoginFailures(emailInput: string): Promise<void> {
  const version = keyVersion("AUTH_RATE_LIMIT_HMAC_KEY_VERSION");
  const hash = rateKeyHash("login-failure-email", normalizeAuthEmail(emailInput), version);
  await pool.execute("DELETE FROM auth_rate_limit_buckets WHERE operation='login-failure-email' AND key_version=? AND key_hash=?", [version, hash]);
}

export function authOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export type PersistentRegistration = {
  sessionId: string;
  email: string;
  firstName: string;
  otp: string;
  generation: number;
  otpExpiresAt: Date;
  sessionExpiresAt: Date;
};

type RegistrationInput = {
  sessionId: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  ip: string;
};

export async function startPersistentRegistration(input: Omit<RegistrationInput, "sessionId">): Promise<PersistentRegistration> {
  const email = normalizeAuthEmail(input.email);
  const now = Date.now();
  const limit = await reservePersistentRateLimit([
    { operation: "register-send-email", key: email, limit: 5, windowSeconds: 3600 },
    { operation: "register-send-ip", key: input.ip || "unknown", limit: 20, windowSeconds: 3600 },
  ]);
  if (!limit.ok) {
    if ("unavailable" in limit) throw new PersistentRegistrationError("AUTH_RATE_LIMIT_UNAVAILABLE");
    throw new PersistentRegistrationError("AUTH_RATE_LIMITED", limit.retryAfterSeconds);
  }

  const sessionId = cryptoRandomUuid();
  const generation = 1;
  const otp = authOtpCode();
  const salt = randomBytes(16);
  const otpVersion = keyVersion("AUTH_OTP_KEY_VERSION");
  const createdAt = new Date(now);
  const sessionExpiresAt = new Date(now + REGISTRATION_SESSION_TTL_MS);
  const otpExpiresAt = new Date(Math.min(now + OTP_TTL_MS, sessionExpiresAt.getTime()));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [active] = await connection.execute<RowDataPacket[]>(
      `SELECT id, status, session_expires_at FROM auth_registration_sessions
        WHERE active_email=? FOR UPDATE`, [email],
    );
    if (active[0]) {
      if (active[0].status === "pending" && dateMs(active[0].session_expires_at) > now) {
        throw new PersistentRegistrationError("AUTH_REGISTRATION_ACTIVE");
      }
      await terminalizeRegistration(connection, String(active[0].id), "expired");
    }
    await connection.execute(
      `INSERT INTO auth_registration_sessions
        (id,email,active_email,first_name,last_name,password_hash,otp_digest,otp_salt,otp_key_version,otp_generation,otp_issued_at,status,delivery_status,created_at,otp_expires_at,session_expires_at,next_send_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?, 'pending','not_sent',?,?,?,?)`,
      [sessionId, email, email, input.firstName, input.lastName, input.passwordHash, otpDigest(sessionId, email, salt, generation, otp, otpVersion), salt, otpVersion, generation, createdAt, createdAt, otpExpiresAt, sessionExpiresAt, new Date(now + RESEND_COOLDOWN_MS)],
    );
    await connection.commit();
    return { sessionId, email, firstName: input.firstName, otp, generation, otpExpiresAt, sessionExpiresAt };
  } catch (error) {
    await connection.rollback();
    if (duplicate(error)) throw new PersistentRegistrationError("AUTH_REGISTRATION_CONCURRENT");
    throw error;
  } finally {
    connection.release();
  }
}

export async function markRegistrationDelivery(sessionId: string, generation: number, status: "sent" | "failed" | "unknown"): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute<any>(
      status === "failed"
        ? `UPDATE auth_registration_sessions SET status='cancelled', delivery_status='failed', cancelled_at=CURRENT_TIMESTAMP(6), active_email=NULL, password_hash=NULL, otp_digest=NULL, otp_salt=NULL
            WHERE id=? AND otp_generation=? AND status='pending'`
        : `UPDATE auth_registration_sessions SET delivery_status=?
            WHERE id=? AND otp_generation=? AND status='pending'`,
      status === "failed" ? [sessionId, generation] : [status, sessionId, generation],
    );
    await connection.commit();
    return Number(result.affectedRows) === 1;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function resendPersistentRegistration(sessionId: string, emailInput: string, ip: string): Promise<PersistentRegistration> {
  const email = normalizeAuthEmail(emailInput);
  const limit = await reservePersistentRateLimit([
    { operation: "register-send-email", key: email, limit: 5, windowSeconds: 3600 },
    { operation: "register-send-ip", key: ip || "unknown", limit: 20, windowSeconds: 3600 },
  ]);
  if (!limit.ok) {
    if ("unavailable" in limit) throw new PersistentRegistrationError("AUTH_RATE_LIMIT_UNAVAILABLE");
    throw new PersistentRegistrationError("AUTH_RATE_LIMITED", limit.retryAfterSeconds);
  }
  const now = Date.now();
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT * FROM auth_registration_sessions WHERE id=? AND email=? FOR UPDATE", [sessionId, email]);
    const row = rows[0];
    if (!row || row.status !== "pending") throw new PersistentRegistrationError("AUTH_REGISTRATION_EXPIRED");
    const sessionExpiresAt = new Date(row.session_expires_at);
    if (sessionExpiresAt.getTime() <= now) {
      await terminalizeRegistration(connection, sessionId, "expired");
      await connection.commit();
      committed = true;
      throw new PersistentRegistrationError("AUTH_REGISTRATION_EXPIRED");
    }
    if (Number(row.send_count) >= MAX_OTP_SENDS) throw new PersistentRegistrationError("AUTH_OTP_SEND_LIMIT");
    const nextSendAt = new Date(row.next_send_at);
    if (nextSendAt.getTime() > now) throw new PersistentRegistrationError("AUTH_OTP_COOLDOWN", Math.ceil((nextSendAt.getTime() - now) / 1000));
    const generation = Number(row.otp_generation) + 1;
    const otp = authOtpCode();
    const salt = randomBytes(16);
    const version = Number(row.otp_key_version);
    const otpExpiresAt = new Date(Math.min(now + OTP_TTL_MS, sessionExpiresAt.getTime()));
    await connection.execute(
      `UPDATE auth_registration_sessions
          SET otp_digest=?, otp_salt=?, otp_generation=?, otp_issued_at=?, send_count=send_count+1,
              otp_expires_at=?, next_send_at=?, delivery_status='not_sent'
        WHERE id=? AND status='pending'`,
      [otpDigest(sessionId, email, salt, generation, otp, version), salt, generation, new Date(now), otpExpiresAt, new Date(now + RESEND_COOLDOWN_MS), sessionId],
    );
    await connection.commit();
    committed = true;
    return { sessionId, email, firstName: row.first_name, otp, generation, otpExpiresAt, sessionExpiresAt };
  } catch (error) {
    if (!committed) await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export type PersistentVerification = {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  userId: string;
};

export async function verifyAndCompletePersistentRegistration(input: { sessionId: string; email: string; otp: string; ip: string }): Promise<PersistentVerification> {
  const email = normalizeAuthEmail(input.email);
  const limit = await reservePersistentRateLimit([
    { operation: "register-verify-session", key: input.sessionId, limit: 10, windowSeconds: 900 },
    { operation: "register-verify-ip", key: input.ip || "unknown", limit: 30, windowSeconds: 900 },
  ]);
  if (!limit.ok) {
    if ("unavailable" in limit) throw new PersistentRegistrationError("AUTH_RATE_LIMIT_UNAVAILABLE");
    throw new PersistentRegistrationError("AUTH_RATE_LIMITED", limit.retryAfterSeconds);
  }
  if (!/^\d{6}$/.test(input.otp)) throw new PersistentRegistrationError("AUTH_OTP_INVALID");
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT * FROM auth_registration_sessions WHERE id=? AND email=? FOR UPDATE", [input.sessionId, email]);
    const row = rows[0];
    const now = Date.now();
    if (!row || row.status !== "pending" || dateMs(row.session_expires_at) <= now || dateMs(row.otp_expires_at) <= now) {
      throw new PersistentRegistrationError("AUTH_REGISTRATION_EXPIRED");
    }
    const attempts = Number(row.verify_attempts);
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await terminalizeRegistration(connection, input.sessionId, "cancelled");
      await connection.commit();
      committed = true;
      throw new PersistentRegistrationError("AUTH_OTP_LOCKED");
    }
    const candidate = otpDigest(input.sessionId, email, Buffer.from(row.otp_salt), Number(row.otp_generation), input.otp, Number(row.otp_key_version));
    const stored = Buffer.from(row.otp_digest);
    const matches = stored.length === candidate.length && timingSafeEqual(stored, candidate);
    if (!matches) {
      if (attempts + 1 >= MAX_OTP_ATTEMPTS) {
        await connection.execute("UPDATE auth_registration_sessions SET verify_attempts=verify_attempts+1 WHERE id=? AND status='pending'", [input.sessionId]);
        await terminalizeRegistration(connection, input.sessionId, "cancelled");
      } else {
        await connection.execute("UPDATE auth_registration_sessions SET verify_attempts=verify_attempts+1 WHERE id=? AND status='pending'", [input.sessionId]);
      }
      await connection.commit();
      committed = true;
      throw new PersistentRegistrationError("AUTH_OTP_INVALID");
    }

    const userId = cryptoRandomUuid();
    await connection.execute(
      `INSERT INTO users (id,email,password_hash,first_name,last_name,role,is_active,email_verified_at)
       VALUES (?,?,?,?,?,'member',1,CURRENT_TIMESTAMP(6))`,
      [userId, email, row.password_hash, row.first_name, row.last_name],
    );
    await allocateVirtualIp(connection, userId);
    await connection.execute(
      `UPDATE auth_registration_sessions
          SET status='consumed', consumed_at=CURRENT_TIMESTAMP(6), active_email=NULL,
              password_hash=NULL, otp_digest=NULL, otp_salt=NULL
        WHERE id=? AND status='pending'`,
      [input.sessionId],
    );
    await connection.commit();
    committed = true;
    return { firstName: row.first_name, lastName: row.last_name, email, passwordHash: row.password_hash, userId };
  } catch (error) {
    if (!committed) await connection.rollback();
    if (duplicate(error)) {
      await cancelPersistentRegistration(input.sessionId);
      throw new PersistentRegistrationError("AUTH_EMAIL_EXISTS");
    }
    throw error;
  } finally { connection.release(); }
}

async function terminalizeRegistration(connection: PoolConnection, sessionId: string, status: "expired" | "cancelled"): Promise<void> {
  await connection.execute(
    `UPDATE auth_registration_sessions
        SET status=?, active_email=NULL, password_hash=NULL, otp_digest=NULL, otp_salt=NULL,
            cancelled_at=IF(?='cancelled',CURRENT_TIMESTAMP(6),cancelled_at)
      WHERE id=? AND status='pending'`,
    [status, status, sessionId],
  );
}

async function cancelPersistentRegistration(sessionId: string): Promise<void> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await terminalizeRegistration(connection, sessionId, "cancelled");
    await connection.commit();
  } catch { await connection.rollback(); } finally { connection.release(); }
}

function cryptoRandomUuid(): string {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function persistOAuthFlow(input: { state: string; provider: "google" | "facebook"; userId: string | null; sessionHash: string | null; purpose?: "login" | "link" | "reauth"; expiresAt?: Date }): Promise<void> {
  const stateHash = createHash("sha256").update(input.state, "utf8").digest();
  await pool.execute(
    `INSERT INTO auth_oauth_flows (state_hash,provider,purpose,user_id,session_hash,status,expires_at)
     VALUES (?,?,?, ?,?,'pending',?)`,
    [stateHash, input.provider, input.purpose ?? (input.userId ? "link" : "login"), input.userId, input.sessionHash ? Buffer.from(input.sessionHash, "hex") : null, input.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000)],
  );
}

export async function consumePersistentOAuthFlow(input: { state: string; provider: "google" | "facebook"; purpose: "login" | "link" | "reauth"; userId: string | null; sessionHash: string | null }): Promise<boolean> {
  const stateHash = createHash("sha256").update(input.state, "utf8").digest();
  const [result] = await pool.execute<any>(
    `UPDATE auth_oauth_flows
        SET status='consumed', consumed_at=CURRENT_TIMESTAMP(6)
      WHERE state_hash=? AND provider=? AND purpose=? AND status='pending'
        AND expires_at>CURRENT_TIMESTAMP(6)
        AND ((purpose='login' AND user_id IS NULL AND session_hash IS NULL)
          OR (purpose IN ('link','reauth') AND user_id=? AND session_hash=?))`,
    [stateHash, input.provider, input.purpose, input.userId, input.sessionHash ? Buffer.from(input.sessionHash, "hex") : null],
  );
  return Number(result.affectedRows) === 1;
}

export async function cleanupPersistentAuth(now = new Date(), limit = 200): Promise<number> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("AUTH_CLEANUP_LIMIT_INVALID");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Expire pending sessions first, clearing sensitive values before any later retention purge.
    const [expired] = await connection.execute<any>(
      `UPDATE auth_registration_sessions
          SET status='expired', active_email=NULL, password_hash=NULL, otp_digest=NULL, otp_salt=NULL
        WHERE status='pending' AND session_expires_at < ?
        LIMIT ${limit}`,
      [now],
    );
    const [rate] = await connection.execute<any>(
      `DELETE FROM auth_rate_limit_buckets WHERE expires_at < ? LIMIT ${limit}`,
      [now],
    );
    const retention = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [registrations] = await connection.execute<any>(
      `DELETE FROM auth_registration_sessions
        WHERE (status='expired' AND session_expires_at < ?)
           OR (status='consumed' AND consumed_at < ?)
           OR (status='cancelled' AND cancelled_at < ?)
        LIMIT ${limit}`,
      [retention, retention, retention],
    );
    const [oauth] = await connection.execute<any>(
      `DELETE FROM auth_oauth_flows
        WHERE status IN ('consumed','failed','expired') AND created_at < ?
        LIMIT ${limit}`,
      [retention],
    );
    await connection.commit();
    return Number(expired.affectedRows ?? 0) + Number(rate.affectedRows ?? 0)
      + Number(registrations.affectedRows ?? 0) + Number(oauth.affectedRows ?? 0);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
