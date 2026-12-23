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

test("013 postflight passes when both 012 and 013 history rows exist and fails when 013 or marker is invalid", async () => {
  const { postflight } = require(runner);
  const makeMockConn = ({ history, marker, fkCount = 3, ckCount = 5 }) => ({
    async query(sql) {
      if (sql.includes("INFORMATION_SCHEMA.TABLES")) {
        return [[
          "users", "schema_migrations", "auth_persistence_schema_state", "auth_oauth_flows",
          "auth_session_registry", "auth_reauth_grants", "auth_session_security_schema_state",
        ].map((TABLE_NAME) => ({ TABLE_NAME }))];
      }
      if (sql.includes("FROM schema_migrations")) return [history];
      if (sql.includes("FROM auth_session_security_schema_state")) return [marker];
      if (sql.includes("FROM auth_persistence_schema_state")) return [[{ migration_version: 12, application_revision: 2 }]];
      if (sql.includes("REFERENTIAL_CONSTRAINTS")) return [[{ count: fkCount }]];
      if (sql.includes("TABLE_CONSTRAINTS")) return [[{ count: ckCount }]];
      throw new Error(`UNEXPECTED_SQL: ${sql}`);
    },
  });

  const okResult = await postflight(makeMockConn({
    history: [{ filename: "012_auth_persistence.sql" }, { filename: "013_auth_session_security.sql" }],
    marker: [{ singleton_id: 1, migration_version: 13, application_revision: 1 }],
  }));
  assert.equal(okResult.tables, 3);
  assert.equal(okResult.foreignKeys, 3);
  assert.equal(okResult.checks, 5);
  assert.equal(okResult.history, 1);
  assert.equal(okResult.history012, 1);
  assert.equal(okResult.markerVersion, "13/1");

  await assert.rejects(
    () => postflight(makeMockConn({
      history: [{ filename: "012_auth_persistence.sql" }],
      marker: [{ singleton_id: 1, migration_version: 13, application_revision: 1 }],
    })),
    (err) => err.code === "POSTFLIGHT_SCHEMA_INCOMPLETE",
  );

  await assert.rejects(
    () => postflight(makeMockConn({
      history: [{ filename: "012_auth_persistence.sql" }, { filename: "013_auth_session_security.sql" }],
      marker: [{ singleton_id: 1, migration_version: 13, application_revision: 99 }],
    })),
    (err) => err.code === "POSTFLIGHT_SCHEMA_INCOMPLETE",
  );
});
