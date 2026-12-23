const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runnerPath = path.join(root, "scripts", "validate-local-migrations-qa.cjs");
const { MIGRATIONS, resolveQaTarget, readAdditiveSql, splitSqlStatements } = require(runnerPath);

test("QA migration runner rejects port 3306, main database personal_site, and main MySQL datadir", () => {
  const baseEnv = {
    LOCAL_MIGRATION_QA_ONLY: "1",
    DB_HOST: "127.0.0.1",
    DB_PORT: "3307",
    DB_NAME: "personal_site_migration_qa",
    DB_USER: "qa_mig_user",
    DB_PASSWORD: "ephemeral-test-password",
    LOCAL_MIGRATION_QA_BACKUP_VERIFIED: "yes",
    LOCAL_MIGRATION_QA_EXPECTED_DATADIR: "D:\\TheLiems-Backups\\local-database-qa\\mysql-3307\\datadir",
  };

  assert.equal(resolveQaTarget(baseEnv).port, 3307);

  assert.throws(
    () => resolveQaTarget({ ...baseEnv, LOCAL_MIGRATION_QA_ONLY: "0" }),
    (err) => err.code === "LOCAL_MIGRATION_QA_ONLY_REQUIRED",
  );
  assert.throws(
    () => resolveQaTarget({ ...baseEnv, DB_PORT: "3306" }),
    (err) => err.code === "QA_PORT_REJECTED",
  );
  assert.throws(
    () => resolveQaTarget({ ...baseEnv, DB_NAME: "personal_site" }),
    (err) => err.code === "QA_DATABASE_ALLOWLIST_REQUIRED",
  );
  assert.throws(
    () => resolveQaTarget({ ...baseEnv, DB_HOST: "10.0.0.5" }),
    (err) => err.code === "QA_HOST_MUST_BE_LOOPBACK",
  );
  assert.throws(
    () => resolveQaTarget({ ...baseEnv, LOCAL_MIGRATION_QA_BACKUP_VERIFIED: "no" }),
    (err) => err.code === "QA_BACKUP_VERIFICATION_REQUIRED",
  );
  assert.throws(
    () => resolveQaTarget({ ...baseEnv, LOCAL_MIGRATION_QA_EXPECTED_DATADIR: "C:\\ProgramData\\MySQL\\MySQL Server 8.0\\Data" }),
    (err) => err.code === "QA_MAIN_MYSQL_DATADIR_REJECTED",
  );
});

test("QA migration runner CLI fails closed before connecting when port is 3306 or guard is absent", () => {
  const noGuard = spawnSync(process.execPath, [runnerPath, "--check"], { cwd: root, encoding: "utf8", env: {} });
  assert.notEqual(noGuard.status, 0);
  assert.match(noGuard.stdout + noGuard.stderr, /LOCAL_MIGRATION_QA_ONLY_REQUIRED/);

  const port3306 = spawnSync(process.execPath, [runnerPath, "--apply"], {
    cwd: root,
    encoding: "utf8",
    env: {
      LOCAL_MIGRATION_QA_ONLY: "1",
      DB_HOST: "127.0.0.1",
      DB_PORT: "3306",
      DB_NAME: "personal_site",
      DB_USER: "root",
      DB_PASSWORD: "x",
      LOCAL_MIGRATION_QA_BACKUP_VERIFIED: "yes",
      LOCAL_MIGRATION_QA_EXPECTED_DATADIR: "D:\\TheLiems-Backups\\local-database-qa\\datadir",
    },
  });
  assert.notEqual(port3306.status, 0);
  assert.match(port3306.stdout + port3306.stderr, /QA_PORT_REJECTED/);
});

test("All planned migration SQL files 008 and 012-016 are purely additive and parse cleanly", () => {
  assert.deepEqual(
    MIGRATIONS.map((m) => m.id),
    ["008", "012", "013", "014", "015", "016"],
  );
  for (const spec of MIGRATIONS) {
    const { text, sha256 } = readAdditiveSql(spec.sqlPath);
    assert.equal(sha256.length, 64);
    const statements = splitSqlStatements(text);
    assert.ok(statements.length >= 2, `Expected >=2 SQL statements in ${spec.filename}`);
  }
});
