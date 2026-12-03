const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const sqlFile = path.join(root, "sql", "planned", "013_auth_session_security.sql");
const runner = path.join(root, "scripts", "migrate-auth-013.cjs");

test("013 session security SQL is additive and includes registry/re-auth/marker", () => {
  const sql = fs.readFileSync(sqlFile, "utf8");
  assert.match(sql, /CREATE TABLE auth_session_registry/);
  assert.match(sql, /CREATE TABLE auth_reauth_grants/);
  assert.match(sql, /CREATE TABLE auth_session_security_schema_state/);
  assert.doesNotMatch(sql, /^\s*(DROP\s+TABLE|TRUNCATE|DELETE|INSERT\s+INTO)\b/im);
  assert.equal(crypto.createHash("sha256").update(sql).digest("hex").length, 64);
});

test("013 runner fails closed before any connection without QA guard and on port 3306", () => {
  const missing = spawnSync(process.execPath, [runner, "--check"], { cwd: root, encoding: "utf8", env: {} });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stdout + missing.stderr, /AUTH_QA_ONLY_REQUIRED/);
  const blocked = spawnSync(process.execPath, [runner, "--check"], { cwd: root, encoding: "utf8", env: {
    AUTH_QA_ONLY: "1", DB_HOST: "127.0.0.1", DB_PORT: "3306", DB_NAME: "auth_qa_negative", AUTH_QA_EXPECTED_DATADIR: "C:\\qa\\mysql-data", AUTH_013_APP_STOPPED: "yes", AUTH_013_WRITERS_STOPPED: "yes", AUTH_013_BACKUP_RECEIPT: "C:\\qa\\receipt.json",
  } });
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stdout + blocked.stderr, /QA_PORT_REJECTED/);
});
