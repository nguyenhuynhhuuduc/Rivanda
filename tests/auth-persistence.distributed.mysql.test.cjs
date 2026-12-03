// QA-only distributed checks. Requires an isolated auth_qa_* schema on a non-3306 port.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { spawn } = require("node:child_process");
const mysql = require("mysql2/promise");

const enabled = Boolean(process.env.AUTH_QA_DATABASE);
const qa = (name, fn) => test(name, { skip: !enabled }, fn);
let pool;

before(async () => {
  if (!enabled) return;
  assert.match(process.env.AUTH_QA_DATABASE, /^auth_qa_[a-z0-9_-]+$/i);
  assert.notEqual(Number(process.env.AUTH_QA_PORT), 3306);
  process.env.AUTH_PERSISTENCE = "mysql";
  process.env.AUTH_OTP_HMAC_SECRET = "synthetic-otp-hmac-secret-for-qa-only-32chars";
  process.env.AUTH_OTP_KEY_VERSION = "1";
  process.env.AUTH_RATE_LIMIT_HMAC_SECRET = "synthetic-rate-hmac-secret-for-qa-only-32chars";
  process.env.AUTH_RATE_LIMIT_HMAC_KEY_VERSION = "1";
  pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 8 });
});

after(async () => { if (pool) await pool.end(); });

function worker(mode, extra = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, "helpers", "auth-persistence-worker.cjs")], {
      env: { ...process.env, AUTH_QA_WORK: mode, ...extra },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", code => resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

async function start(email, ip = `198.51.100.${Math.floor(Math.random() * 200) + 20}`) {
  const result = await worker("otp-start", { AUTH_QA_EMAIL: email, AUTH_QA_IP: ip });
  assert.equal(result.code, 0, result.stderr);
  return JSON.parse(result.stdout);
}

async function removeSession(sessionId, email) {
  await pool.execute("DELETE FROM auth_registration_sessions WHERE id=?", [sessionId]);
  await pool.execute("DELETE FROM users WHERE email=?", [email]);
}

qa("OTP survives process restart: process A starts, process B verifies and creates one user", async () => {
  const email = `distributed-${crypto.randomUUID()}@example.invalid`;
  const ip = "198.51.100.21";
  const started = await start(email, ip); // worker exits: process A is gone before process B starts.
  const verified = await worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: started.otp, AUTH_QA_IP: ip });
  assert.equal(verified.code, 0, verified.stderr);
  const payload = JSON.parse(verified.stdout);
  const [[session]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(session.status, "consumed");
  assert.equal(session.active_email, null);
  assert.equal(session.password_hash, null);
  assert.equal(session.otp_digest, null);
  const [[users]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE email=?", [email]);
  assert.equal(Number(users.n), 1);
  await removeSession(started.sessionId, email);
});

qa("Two independent processes verifying the same OTP create exactly one user", async () => {
  const email = `verify-race-${crypto.randomUUID()}@example.invalid`;
  const ip = "198.51.100.22";
  const started = await start(email, ip);
  const [a, b] = await Promise.all([
    worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: started.otp, AUTH_QA_IP: ip }),
    worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: started.otp, AUTH_QA_IP: ip }),
  ]);
  assert.equal([a, b].filter(r => r.code === 0).length, 1);
  assert.equal([a, b].filter(r => r.code !== 0).length, 1);
  const [[users]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE email=?", [email]);
  assert.equal(Number(users.n), 1);
  await removeSession(started.sessionId, email);
});

qa("Invalid OTP never creates a user or email_verified_at state", async () => {
  const email = `invalid-otp-${crypto.randomUUID()}@example.invalid`;
  const started = await start(email, "198.51.100.25");
  const failed = await worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: "000000", AUTH_QA_IP: "198.51.100.25" });
  assert.notEqual(failed.code, 0);
  const [[row]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE email=?", [email]);
  assert.equal(Number(row.n), 0);
  await removeSession(started.sessionId, email);
});

qa("Five wrong OTP attempts terminalize the session and clear its payload", async () => {
  const email = `wrong-limit-${crypto.randomUUID()}@example.invalid`;
  const started = await start(email, "198.51.100.28");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const failed = await worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: "000000", AUTH_QA_IP: "198.51.100.28" });
    assert.notEqual(failed.code, 0);
  }
  const [[session]] = await pool.query("SELECT status,verify_attempts,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(session.status, "cancelled");
  assert.equal(Number(session.verify_attempts), 5);
  assert.equal(session.active_email, null);
  assert.equal(session.password_hash, null);
  assert.equal(session.otp_digest, null);
  const [[users]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE email=?", [email]);
  assert.equal(Number(users.n), 0);
  await removeSession(started.sessionId, email);
});

qa("Resend cooldown rejects an immediate request and allows a later resend", async () => {
  const email = `cooldown-${crypto.randomUUID()}@example.invalid`;
  const ip = "198.51.100.29";
  const started = await start(email, ip);
  const blocked = await worker("otp-resend", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_IP: ip });
  assert.notEqual(blocked.code, 0);
  await pool.execute("UPDATE auth_registration_sessions SET next_send_at=DATE_SUB(NOW(6), INTERVAL 1 SECOND) WHERE id=?", [started.sessionId]);
  const resent = await worker("otp-resend", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_IP: ip });
  assert.equal(resent.code, 0, resent.stderr);
  assert.notEqual(JSON.parse(resent.stdout).otp, started.otp);
  await removeSession(started.sessionId, email);
});

qa("Concurrent resend keeps cooldown/send_count, invalidates the old OTP and does not extend session TTL", async () => {
  const email = `resend-race-${crypto.randomUUID()}@example.invalid`;
  const ip = "198.51.100.23";
  const started = await start(email, ip);
  const [[before]] = await pool.query("SELECT session_expires_at,created_at FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  await pool.execute("UPDATE auth_registration_sessions SET next_send_at=NOW(6) WHERE id=?", [started.sessionId]);
  const [a, b] = await Promise.all([
    worker("otp-resend", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_IP: ip }),
    worker("otp-resend", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_IP: ip }),
  ]);
  assert.equal([a, b].filter(r => r.code === 0).length, 1);
  assert.equal([a, b].filter(r => r.code !== 0).length, 1);
  const resent = JSON.parse([a, b].find(r => r.code === 0).stdout);
  const [[row]] = await pool.query("SELECT send_count,otp_generation,verify_attempts,session_expires_at,created_at FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(Number(row.send_count), 2);
  assert.equal(Number(row.otp_generation), 2);
  assert.equal(Number(row.verify_attempts), 0);
  assert.equal(new Date(row.session_expires_at).getTime(), new Date(before.session_expires_at).getTime());
  assert.equal(new Date(row.created_at).getTime(), new Date(before.created_at).getTime());
  const old = await worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: started.otp, AUTH_QA_IP: ip });
  assert.notEqual(old.code, 0);
  const current = await worker("otp-verify", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_OTP: resent.otp, AUTH_QA_IP: ip });
  assert.equal(current.code, 0, current.stderr);
  await removeSession(started.sessionId, email);
});

qa("Expired pending session is terminalized and does not permanently reserve an email", async () => {
  const email = `expired-${crypto.randomUUID()}@example.invalid`;
  const started = await start(email);
  await pool.execute(
    "UPDATE auth_registration_sessions SET created_at=DATE_SUB(NOW(6),INTERVAL 10 MINUTE),otp_issued_at=DATE_SUB(NOW(6),INTERVAL 8 MINUTE),otp_expires_at=DATE_SUB(NOW(6),INTERVAL 5 MINUTE),session_expires_at=DATE_SUB(NOW(6),INTERVAL 1 MINUTE) WHERE id=?",
    [started.sessionId],
  );
  const replacement = await start(email, "198.51.100.24");
  const [[old]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(old.status, "expired");
  assert.equal(old.active_email, null);
  assert.equal(old.password_hash, null);
  assert.equal(old.otp_digest, null);
  await removeSession(started.sessionId, email);
  await removeSession(replacement.sessionId, email);
});

qa("Bounded cleanup clears expired registration payload without touching a valid pending session", async () => {
  const auth = require("./helpers/discovery-loader.cjs").discoveryLoader(pool)('src/lib/auth-persistence.ts');
  const expiredEmail = `cleanup-expired-${crypto.randomUUID()}@example.invalid`;
  const validEmail = `cleanup-valid-${crypto.randomUUID()}@example.invalid`;
  const expiredId = crypto.randomUUID();
  const validId = crypto.randomUUID();
  await pool.execute(
    "INSERT INTO auth_registration_sessions(id,email,active_email,first_name,last_name,password_hash,otp_digest,otp_salt,otp_key_version,otp_generation,otp_issued_at,status,delivery_status,verify_attempts,send_count,created_at,otp_expires_at,session_expires_at,next_send_at) VALUES(?,?,?,?,?,?,UNHEX(REPEAT('11',32)),UNHEX(REPEAT('22',16)),1,1,DATE_SUB(NOW(6),INTERVAL 8 MINUTE),'pending','not_sent',0,1,DATE_SUB(NOW(6),INTERVAL 10 MINUTE),DATE_SUB(NOW(6),INTERVAL 5 MINUTE),DATE_SUB(NOW(6),INTERVAL 1 MINUTE),NOW(6))",
    [expiredId, expiredEmail, expiredEmail, "Expired", "QA", "temporary-hash"],
  );
  await pool.execute(
    "INSERT INTO auth_registration_sessions(id,email,active_email,first_name,last_name,password_hash,otp_digest,otp_salt,otp_key_version,otp_generation,otp_issued_at,status,delivery_status,verify_attempts,send_count,created_at,otp_expires_at,session_expires_at,next_send_at) VALUES(?,?,?,?,?,?,UNHEX(REPEAT('33',32)),UNHEX(REPEAT('44',16)),1,1,NOW(6),'pending','not_sent',0,1,NOW(6),DATE_ADD(NOW(6),INTERVAL 5 MINUTE),DATE_ADD(NOW(6),INTERVAL 15 MINUTE),DATE_ADD(NOW(6),INTERVAL 60 SECOND))",
    [validId, validEmail, validEmail, "Valid", "QA", "valid-hash"],
  );
  await auth.cleanupPersistentAuth(new Date(), 10);
  const [[expired]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [expiredId]);
  const [[valid]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [validId]);
  assert.equal(expired.status, "expired");
  assert.equal(expired.active_email, null);
  assert.equal(expired.password_hash, null);
  assert.equal(expired.otp_digest, null);
  assert.equal(valid.status, "pending");
  assert.equal(valid.active_email, validEmail);
  assert.equal(valid.password_hash, "valid-hash");
  await pool.execute("DELETE FROM auth_registration_sessions WHERE id IN (?,?)", [expiredId, validId]);
});

qa("SMTP fixture states are generation-safe: stale completion cannot cancel a newer OTP", async () => {
  const auth = require("./helpers/discovery-loader.cjs").discoveryLoader(pool)('src/lib/auth-persistence.ts');
  const email = `smtp-generation-${crypto.randomUUID()}@example.invalid`;
  const started = await start(email, "198.51.100.26");
  await pool.execute("UPDATE auth_registration_sessions SET next_send_at=NOW(6) WHERE id=?", [started.sessionId]);
  const resentResult = await worker("otp-resend", { AUTH_QA_SESSION_ID: started.sessionId, AUTH_QA_EMAIL: email, AUTH_QA_IP: "198.51.100.26" });
  assert.equal(resentResult.code, 0, resentResult.stderr);
  const resent = JSON.parse(resentResult.stdout);
  assert.equal(await auth.markRegistrationDelivery(started.sessionId, started.generation, "failed"), false);
  const [[afterStale]] = await pool.query("SELECT status,otp_generation,delivery_status,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(afterStale.status, "pending");
  assert.equal(Number(afterStale.otp_generation), resent.generation);
  assert.equal(afterStale.delivery_status, "not_sent");
  assert.ok(afterStale.otp_digest);
  assert.equal(await auth.markRegistrationDelivery(started.sessionId, resent.generation, "unknown"), true);
  const [[afterUnknown]] = await pool.query("SELECT delivery_status FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(afterUnknown.delivery_status, "unknown");
  await removeSession(started.sessionId, email);

  const failedEmail = `smtp-failed-${crypto.randomUUID()}@example.invalid`;
  const failed = await start(failedEmail, "198.51.100.27");
  assert.equal(await auth.markRegistrationDelivery(failed.sessionId, failed.generation, "failed"), true);
  const [[terminal]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [failed.sessionId]);
  assert.equal(terminal.status, "cancelled");
  assert.equal(terminal.active_email, null);
  assert.equal(terminal.password_hash, null);
  assert.equal(terminal.otp_digest, null);
  await removeSession(failed.sessionId, failedEmail);
});

qa("Distributed password compare-and-swap prevents lost update", async () => {
  const user = { id: crypto.randomUUID(), email: `password-race-${crypto.randomUUID()}@example.invalid` };
  await pool.execute("INSERT INTO users(id,email,password_hash,first_name,last_name,role,is_active) VALUES(?,?,?,'Password','Race','member',1)", [user.id, user.email, "old-password-hash"]);
  const [a, b] = await Promise.all([
    worker("password-cas", { AUTH_QA_USER_ID: user.id, AUTH_QA_EXPECTED_HASH: "old-password-hash", AUTH_QA_NEW_HASH: "new-hash-a" }),
    worker("password-cas", { AUTH_QA_USER_ID: user.id, AUTH_QA_EXPECTED_HASH: "old-password-hash", AUTH_QA_NEW_HASH: "new-hash-b" }),
  ]);
  assert.equal([a, b].filter(r => r.code === 0 && JSON.parse(r.stdout).ok).length, 1);
  assert.equal([a, b].filter(r => r.code === 0 && !JSON.parse(r.stdout).ok).length, 1);
  const [[row]] = await pool.query("SELECT password_hash FROM users WHERE id=?", [user.id]);
  assert.ok(["new-hash-a", "new-hash-b"].includes(row.password_hash));
  await pool.execute("DELETE FROM users WHERE id=?", [user.id]);
});

qa("Distributed reset/change race is serialized and reset tokens are invalidated after a password change", async () => {
  const user = { id: crypto.randomUUID(), email: `reset-race-${crypto.randomUUID()}@example.invalid` };
  await pool.execute("INSERT INTO users(id,email,password_hash,first_name,last_name,role,is_active) VALUES(?,?,?,'Reset','Race','member',1)", [user.id, user.email, "old-reset-hash"]);
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await pool.execute("INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at) VALUES(?,?,?,DATE_ADD(NOW(),INTERVAL 1 HOUR))", [crypto.randomUUID(), user.id, tokenHash]);
  const [change, reset] = await Promise.all([
    worker("password-cas", { AUTH_QA_USER_ID: user.id, AUTH_QA_EXPECTED_HASH: "old-reset-hash", AUTH_QA_NEW_HASH: "change-hash" }),
    worker("reset-consume", { AUTH_QA_RESET_TOKEN: token, AUTH_QA_NEW_HASH: "reset-hash" }),
  ]);
  assert.equal(change.code, 0, change.stderr);
  assert.equal(reset.code, 0, reset.stderr);
  const changeOk = JSON.parse(change.stdout).ok;
  const resetOk = JSON.parse(reset.stdout).ok;
  assert.ok(changeOk || resetOk);
  const [[row]] = await pool.query("SELECT password_hash FROM users WHERE id=?", [user.id]);
  assert.ok(["change-hash", "reset-hash"].includes(row.password_hash));
  const [[oldToken]] = await pool.query("SELECT used_at FROM password_reset_tokens WHERE user_id=?", [user.id]);
  assert.ok(oldToken.used_at);
  await pool.execute("DELETE FROM password_reset_tokens WHERE user_id=?", [user.id]);
  await pool.execute("DELETE FROM users WHERE id=?", [user.id]);
});
