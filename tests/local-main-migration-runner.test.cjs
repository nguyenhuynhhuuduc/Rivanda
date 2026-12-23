const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runnerPath = path.join(root, "scripts", "apply-local-main-migrations.cjs");
const {
  ALLOWED_MIGRATION_IDS,
  parseMainArgs,
  verifyBackupManifest,
  getApprovedMigrationSpecs,
  verifyMigrationChecksums,
  resolveMainTarget,
} = require(runnerPath);

function makeTempVerifiedBackup({ verified = true, restoreStatus = "PASS", port = 3306, database = "personal_site", tamperChecksum = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "theliems-main-runner-test-"));
  const files = {};
  for (let i = 1; i <= 9; i += 1) {
    const name = `artifact-${i}.json`;
    const content = JSON.stringify({ i });
    fs.writeFileSync(path.join(dir, name), content, "utf8");
    files[name] = crypto.createHash("sha256").update(content).digest("hex");
  }
  const manifest = {
    backupId: "test-backup",
    verified,
    verifiedAt: new Date().toISOString(),
    restoreVerification: { status: restoreStatus },
    source: { port, database },
    security: { decryptRoundTripPassed: true },
    inventorySummary: { tables: 55 },
  };
  const manifestPath = path.join(dir, "BACKUP-MANIFEST.json");
  const manifestText = JSON.stringify(manifest, null, 2);
  fs.writeFileSync(manifestPath, manifestText, "utf8");
  files["BACKUP-MANIFEST.json"] = crypto.createHash("sha256").update(manifestText).digest("hex");
  if (tamperChecksum) files["artifact-1.json"] = "0".repeat(64);
  const checksumLines = Object.entries(files).map(([f, h]) => `${h}  ${f}`).join("\n") + "\n";
  fs.writeFileSync(path.join(dir, "CHECKSUMS.sha256"), checksumLines, "utf8");
  return { dir, manifestPath };
}

test("Main runner defaults to --check, rejects --include-008, and restricts allowlist to 012-016", () => {
  assert.deepEqual(parseMainArgs([]), { mode: "check", apply: false });
  assert.deepEqual(parseMainArgs(["--check"]), { mode: "check", apply: false });
  assert.deepEqual(parseMainArgs(["--apply"]), { mode: "apply", apply: true });
  assert.throws(() => parseMainArgs(["--include-008"]), (err) => err.code === "MIGRATION_008_DEFERRED_AND_DISALLOWED");
  assert.throws(() => parseMainArgs(["--apply", "--include-008"]), (err) => err.code === "MIGRATION_008_DEFERRED_AND_DISALLOWED");
  assert.throws(() => parseMainArgs(["--force"]), (err) => err.code === "INVALID_ARGUMENTS");

  assert.deepEqual(ALLOWED_MIGRATION_IDS, ["012", "013", "014", "015", "016"]);
  const specs = getApprovedMigrationSpecs();
  assert.deepEqual(specs.map((s) => s.id), ["012", "013", "014", "015", "016"]);
  const verifiedSql = verifyMigrationChecksums(specs);
  assert.equal(Object.keys(verifiedSql).length, 5);
});

test("Main runner rejects Railway, production, remote hosts, wrong port/DB, unverified backup, and missing apply approvals", () => {
  const { dir, manifestPath } = makeTempVerifiedBackup();
  const unverified = makeTempVerifiedBackup({ verified: false });
  const tampered = makeTempVerifiedBackup({ tamperChecksum: true });
  try {
    const validEnv = {
      LOCAL_MAIN_MIGRATION_TARGET: "127.0.0.1:3306/personal_site",
      DB_HOST: "127.0.0.1",
      DB_PORT: "3306",
      DB_NAME: "personal_site",
      DB_USER: "root",
      DB_PASSWORD: "secret-test-value",
      LOCAL_MAIN_BACKUP_MANIFEST: manifestPath,
      ALLOW_LOCAL_MAIN_MIGRATIONS: "explicitly-approved",
      LOCAL_MAIN_MAINTENANCE_CONFIRMED: "yes",
    };

    const okCheck = resolveMainTarget(validEnv, { apply: false });
    assert.equal(okCheck.port, 3306);
    assert.equal(okCheck.database, "personal_site");
    assert.equal(okCheck.backup.backupId, "test-backup");

    const okApply = resolveMainTarget(validEnv, { apply: true });
    assert.equal(okApply.database, "personal_site");

    assert.throws(
      () => resolveMainTarget({ ...validEnv, RAILWAY_ENVIRONMENT: "staging" }),
      (err) => err.code === "RAILWAY_ENVIRONMENT_REJECTED",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, NODE_ENV: "production" }),
      (err) => err.code === "PRODUCTION_ENVIRONMENT_REJECTED",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, MYSQL_URL: "mysql://remote:3306/railway" }),
      (err) => err.code === "REMOTE_CONNECTION_URL_REJECTED",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, DB_HOST: "mysql.railway.internal" }),
      (err) => err.code === "NON_LOOPBACK_HOST_REJECTED",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, DB_PORT: "3307" }),
      (err) => err.code === "MAIN_LOCAL_PORT_MUST_BE_3306",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, DB_NAME: "railway" }),
      (err) => err.code === "MAIN_LOCAL_DATABASE_MUST_BE_PERSONAL_SITE",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, LOCAL_MAIN_BACKUP_MANIFEST: unverified.manifestPath }),
      (err) => err.code === "BACKUP_NOT_VERIFIED_FOR_MAIN_LOCAL",
    );
    assert.throws(
      () => verifyBackupManifest(tampered.manifestPath),
      (err) => err.code === "BACKUP_FILE_CHECKSUM_MISMATCH",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, ALLOW_LOCAL_MAIN_MIGRATIONS: "no" }, { apply: true }),
      (err) => err.code === "EXPLICIT_MAIN_MIGRATION_APPROVAL_REQUIRED",
    );
    assert.throws(
      () => resolveMainTarget({ ...validEnv, LOCAL_MAIN_MAINTENANCE_CONFIRMED: "no" }, { apply: true }),
      (err) => err.code === "MAINTENANCE_CONFIRMATION_REQUIRED",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(unverified.dir, { recursive: true, force: true });
    fs.rmSync(tampered.dir, { recursive: true, force: true });
  }
});

test("Main runner CLI fails closed before connecting when target confirmation or approval is missing", () => {
  const noEnv = spawnSync(process.execPath, [runnerPath], { cwd: root, encoding: "utf8", env: {} });
  assert.notEqual(noEnv.status, 0);
  assert.match(noEnv.stdout + noEnv.stderr, /LOCAL_MAIN_TARGET_CONFIRMATION_REQUIRED/);

  const disallow008 = spawnSync(process.execPath, [runnerPath, "--include-008"], { cwd: root, encoding: "utf8", env: {} });
  assert.notEqual(disallow008.status, 0);
  assert.match(disallow008.stdout + disallow008.stderr, /MIGRATION_008_DEFERRED_AND_DISALLOWED/);
});
