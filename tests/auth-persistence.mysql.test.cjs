const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const path = require("node:path");
const mysql = require("mysql2/promise");
const { discoveryLoader } = require("./helpers/discovery-loader.cjs");

const enabled = Boolean(process.env.AUTH_QA_DATABASE);
const qa = (name, fn) => test(name, { skip: !enabled }, fn);
let pool;
const dbName = () => process.env.AUTH_QA_DATABASE || "";
const qaEnv = () => ({ ...process.env, AUTH_QA_WORK: undefined });

before(async () => {
  if (!enabled) return;
  assert.match(dbName(), /^auth_qa_[a-z0-9_-]+$/i);
  assert.notEqual(Number(process.env.AUTH_QA_PORT), 3306);
  pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: dbName(), connectionLimit: 8 });
});

after(async () => { if (pool) await pool.end(); });

function worker(mode, key) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, "helpers", "auth-persistence-worker.cjs")], { env: { ...qaEnv(), AUTH_QA_WORK: mode, AUTH_QA_KEY: key }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    child.stdout.on("data", chunk => { out += chunk; });
    child.stderr.on("data", chunk => { err += chunk; });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(err || `worker_${code}`)));
  });
}

qa("QA schema 012 revision 2 có marker và toàn bộ ràng buộc chính", async () => {
  const [[marker]] = await pool.query("SELECT migration_version,application_revision FROM auth_persistence_schema_state WHERE singleton_id=1");
  assert.deepEqual({ migration_version: Number(marker.migration_version), application_revision: Number(marker.application_revision) }, { migration_version: 12, application_revision: 2 });
  const [[history]] = await pool.query("SELECT COUNT(*) AS n FROM schema_migrations WHERE filename='012_auth_persistence.sql'");
  assert.equal(Number(history.n), 1);
  const [[fk]] = await pool.query("SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME='fk_auth_oauth_user'");
  assert.equal(Number(fk.n), 1);
});

qa("active registration email UNIQUE ngăn hai phiên đồng thời", async () => {
  const email = `qa-${crypto.randomUUID()}@example.invalid`;
  const insert = async id => pool.execute("INSERT INTO auth_registration_sessions(id,email,active_email,first_name,last_name,password_hash,otp_digest,otp_salt,otp_key_version,otp_generation,otp_issued_at,status,delivery_status,created_at,otp_expires_at,session_expires_at,next_send_at) VALUES(?,?,?,?,?,?,UNHEX(REPEAT('11',32)),UNHEX(REPEAT('22',16)),1,1,NOW(6),'pending','not_sent',NOW(6),DATE_ADD(NOW(6),INTERVAL 5 MINUTE),DATE_ADD(NOW(6),INTERVAL 15 MINUTE),DATE_ADD(NOW(6),INTERVAL 60 SECOND))", [id, email, email, "QA", "", "hash"]);
  const results = await Promise.allSettled([insert(crypto.randomUUID()), insert(crypto.randomUUID())]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.filter(r => r.status === "rejected" && r.reason.code === "ER_DUP_ENTRY").length, 1);
  await pool.execute("DELETE FROM auth_registration_sessions WHERE email=?", [email]);
});

qa("rate-limit reservation dùng hai process và chỉ một winner", async () => {
  const key = crypto.randomBytes(32).toString("hex");
  const [a, b] = await Promise.all([worker("rate", key), worker("rate", key)]);
  assert.equal([a.allowed, b.allowed].filter(Boolean).length, 1);
  await pool.execute("DELETE FROM auth_rate_limit_buckets WHERE operation='qa-concurrent' AND key_hash=UNHEX(?)", [key]);
});

qa("fixed-window boundary starts a fresh bucket without resetting the previous window", async () => {
  const auth = discoveryLoader(pool)('src/lib/auth-persistence.ts');
  const operation = `qa-boundary-${crypto.randomUUID().slice(0, 8)}`;
  const key = `boundary-${crypto.randomUUID()}`;
  assert.equal((await auth.reservePersistentRateLimit([{ operation, key, limit: 1, windowSeconds: 900 }])).ok, true);
  const limited = await auth.reservePersistentRateLimit([{ operation, key, limit: 1, windowSeconds: 900 }]);
  assert.equal(limited.ok, false);
  const [[bucket]] = await pool.query("SELECT window_start FROM auth_rate_limit_buckets WHERE operation=? ORDER BY window_start DESC LIMIT 1", [operation]);
  await pool.execute("UPDATE auth_rate_limit_buckets SET window_start=DATE_SUB(window_start,INTERVAL 900 SECOND),expires_at=DATE_SUB(expires_at,INTERVAL 900 SECOND) WHERE operation=? AND window_start=?", [operation, bucket.window_start]);
  assert.equal((await auth.reservePersistentRateLimit([{ operation, key, limit: 1, windowSeconds: 900 }])).ok, true);
  await pool.execute("DELETE FROM auth_rate_limit_buckets WHERE operation=?", [operation]);
});

qa("OAuth state consume atomic giữa hai process", async () => {
  const state = crypto.randomBytes(32);
  await pool.execute("INSERT INTO auth_oauth_flows(state_hash,provider,purpose,status,expires_at) VALUES(?,?,?,?,DATE_ADD(NOW(6),INTERVAL 10 MINUTE))", [state, "google", "login", "pending"]);
  const key = state.toString("hex");
  const [a, b] = await Promise.all([worker("oauth", key), worker("oauth", key)]);
  assert.equal([a.affectedRows, b.affectedRows].filter(value => value === 1).length, 1);
  assert.equal([a.affectedRows, b.affectedRows].filter(value => value === 0).length, 1);
  await pool.execute("DELETE FROM auth_oauth_flows WHERE state_hash=?", [state]);
});
