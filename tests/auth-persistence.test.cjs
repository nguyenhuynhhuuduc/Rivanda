const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const sql = fs.readFileSync(path.join(root, "sql", "planned", "012_auth_persistence.sql"), "utf8");

test("012 SQL revision 2 is additive and separates OTP/session expiry", () => {
  assert.match(sql, /ADD COLUMN email_verified_at DATETIME\(6\) NULL/);
  assert.match(sql, /otp_expires_at\s+DATETIME\(6\)/);
  assert.match(sql, /session_expires_at\s+DATETIME\(6\)/);
  assert.match(sql, /UNIQUE KEY uq_auth_reg_active_email/);
  assert.match(sql, /send_count BETWEEN 1 AND 3/);
  assert.match(sql, /otp_expires_at <= session_expires_at/);
});

test("012 SQL stores only digests/hashes and no destructive executable statement", () => {
  assert.doesNotMatch(sql, /^\s*(DROP|TRUNCATE|DELETE)\b/im);
  assert.doesNotMatch(sql, /^\s*INSERT\s+INTO\b/im);
  assert.match(sql, /otp_digest\s+BINARY\(32\)/);
  assert.match(sql, /password_hash\s+VARCHAR\(255\)\s+NULL/);
  assert.match(sql, /state_hash\s+BINARY\(32\)/);
});

test("migration runner fails closed without the explicit QA guard", () => {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", "migrate-auth-012.cjs"), "--check"], { cwd: root, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /AUTH_QA_ONLY_REQUIRED/);
});

test("migration runner rejects the website MySQL port before reading credentials", () => {
  const env = {
    ...process.env,
    AUTH_QA_ONLY: "1",
    DB_HOST: "127.0.0.1",
    DB_PORT: "3306",
    DB_NAME: "auth_qa_fixture",
    AUTH_QA_EXPECTED_DATADIR: "C:\\qa\\mysql-data",
    AUTH_012_APP_STOPPED: "yes",
    AUTH_012_WRITERS_STOPPED: "yes",
    AUTH_012_BACKUP_RECEIPT: "C:\\qa\\receipt.json",
  };
  const result = spawnSync(process.execPath, [path.join(root, "scripts", "migrate-auth-012.cjs"), "--check"], { cwd: root, env, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /QA_PORT_REJECTED/);
});

test("persistent branches are explicit and do not silently activate on the current database", () => {
  const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  assert.match(envExample, /AUTH_PERSISTENCE=mysql/);
  assert.match(envExample, /AUTH_QA_ONLY=1/);
  assert.match(fs.readFileSync(path.join(root, "src/lib/auth-persistence.ts"), "utf8"), /=== "mysql"/);
});

test("Phase 2B applies independent persistent OAuth initiate/callback and reset-account limits", () => {
  const start = fs.readFileSync(path.join(root, "src/app/api/auth/[provider]/start/route.ts"), "utf8");
  const callback = fs.readFileSync(path.join(root, "src/app/api/auth/[provider]/callback/route.ts"), "utf8");
  const actions = fs.readFileSync(path.join(root, "src/app/(auth)/actions.ts"), "utf8");
  assert.match(start, /oauth-initiate-ip/);
  assert.match(callback, /oauth-callback-ip/);
  assert.match(actions, /reset-account/);
});
