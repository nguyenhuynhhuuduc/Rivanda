const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const mysql = require("mysql2/promise");

const enabled = Boolean(process.env.AUTH_QA_DATABASE);
const qa = (name, fn) => test(name, { skip: !enabled }, fn);
const root = path.resolve(__dirname, "..");
let pool;

process.on("exit", () => { if (pool) pool.end().catch(() => {}); });
after(async () => { if (pool) { await pool.end(); pool = null; } });

function loadAuthPersistence() {
  const source = fs.readFileSync(path.join(root, "src/lib/auth-persistence.ts"), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: id => id === "./db" ? { pool } : id === "./cyber-ip" ? { allocateVirtualIp: async () => "10.10.1.10" } : require(id),
    process: { env: { ...process.env, AUTH_PERSISTENCE: "mysql", AUTH_OTP_HMAC_SECRET: "qa-otp-hmac-secret-2026-only-xxxxxxxx", AUTH_OTP_KEY_VERSION: "1", AUTH_RATE_LIMIT_HMAC_SECRET: "qa-rate-hmac-secret-2026-only-yyyyyyyy", AUTH_RATE_LIMIT_HMAC_KEY_VERSION: "1" } },
    Buffer, Uint8Array, TextEncoder, TextDecoder, Date, Promise, setTimeout, clearTimeout, console,
  }, { filename: "src/lib/auth-persistence.ts" });
  return exports;
}

qa("persistent OTP create/resend/verify uses MySQL state and clears sensitive payload", async () => {
  pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 4 });
  const auth = loadAuthPersistence();
  const email = `logic-${Date.now()}@example.invalid`;
  const started = await auth.startPersistentRegistration({ firstName: "QA", lastName: "Logic", email, passwordHash: "scrypt-fixture", ip: "203.0.113.10" });
  assert.equal(started.otp.length, 6);
  const [[pending]] = await pool.query("SELECT status,send_count,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(pending.status, "pending");
  assert.equal(Number(pending.send_count), 1);
  assert.equal(pending.active_email, email);
  assert.equal(pending.password_hash, "scrypt-fixture");
  await pool.execute("UPDATE auth_registration_sessions SET next_send_at=DATE_SUB(NOW(6), INTERVAL 1 SECOND) WHERE id=?", [started.sessionId]);
  const resent = await auth.resendPersistentRegistration(started.sessionId, email, "203.0.113.10");
  assert.notEqual(resent.otp, started.otp);
  const completed = await auth.verifyAndCompletePersistentRegistration({ sessionId: started.sessionId, email, otp: resent.otp, ip: "203.0.113.10" });
  assert.equal(completed.email, email);
  const [[created]] = await pool.query("SELECT email_verified_at FROM users WHERE id=?", [completed.userId]);
  assert.ok(created.email_verified_at instanceof Date || created.email_verified_at);
  const [[terminal]] = await pool.query("SELECT status,active_email,password_hash,otp_digest FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  assert.equal(terminal.status, "consumed");
  assert.equal(terminal.active_email, null);
  assert.equal(terminal.password_hash, null);
  assert.equal(terminal.otp_digest, null);
  await pool.execute("DELETE FROM users WHERE id=?", [completed.userId]);
  await pool.execute("DELETE FROM auth_registration_sessions WHERE id=?", [started.sessionId]);
  await pool.end();
  pool = null;
});
