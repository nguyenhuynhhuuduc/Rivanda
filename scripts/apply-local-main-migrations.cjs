/* Main Local Database Migration Runner (127.0.0.1:3306 / personal_site ONLY).
 * Applies ONLY the QA-verified allowlist: 012 -> 013 -> 014 -> 015 -> 016.
 * Explicitly excludes 008 (DEFERRED) and refuses Railway, remote, or production targets.
 * Reuses QA-verified migration specs, SQL parsing, preflight, and postflight logic
 * from scripts/validate-local-migrations-qa.cjs without altering any QA safeguards.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");
const {
  MIGRATIONS,
  readAdditiveSql,
  splitSqlStatements,
  readDbSnapshot,
  runPreflight,
  runStructuralPostflight,
} = require("./validate-local-migrations-qa.cjs");

const LOCK_NAME = "theliems.local.main.migration.v1";
const ALLOWED_MIGRATION_IDS = ["012", "013", "014", "015", "016"];

// Pinned SHA-256 checksums verified during Phase 2B on isolated QA (personal_site_migration_qa)
const VERIFIED_SQL_SHA256 = {
  "012": "9b669da287d9db46a1f04ad8ebbac8471c9b5edf92eb6ae9e4ecc186c7666579",
  "013": "c0822d5744ee428adeed335a5fa295c34ed993c87b2d25f9ee866ed2d6bdd8b2",
  "014": "7eeb32bd1d7089a871b08cf6974573c282b137899fa34dd0b99c79f1e39c681f",
  "015": "75a1f2188564fdbbbdc82ed72933bee1132b67ecfd04b3efe1751de0afce818f",
  "016": "1eb597c5df0bb60fe97f86dc87ba5933d9c8430e8af25b3dd9d3b0fbdd0ba97d",
};

class MainGuardError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.code = code;
    this.details = details;
  }
}

function fail(code, details = {}) {
  throw new MainGuardError(code, details);
}

function parseMainArgs(argv = process.argv.slice(2)) {
  if (argv.length === 0) return { mode: "check", apply: false };
  if (argv.includes("--include-008")) {
    fail("MIGRATION_008_DEFERRED_AND_DISALLOWED");
  }
  if (argv.length !== 1 || !["--check", "--apply"].includes(argv[0])) {
    fail("INVALID_ARGUMENTS", { allowed: ["--check (default)", "--apply"] });
  }
  return { mode: argv[0].slice(2), apply: argv[0] === "--apply" };
}

function verifyBackupManifest(manifestPath) {
  if (!manifestPath || !path.isAbsolute(manifestPath) || !fs.existsSync(manifestPath)) {
    fail("VERIFIED_BACKUP_MANIFEST_REQUIRED");
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    fail("VERIFIED_BACKUP_MANIFEST_UNREADABLE");
  }
  if (
    manifest?.verified !== true ||
    manifest?.restoreVerification?.status !== "PASS" ||
    manifest?.source?.database !== "personal_site" ||
    Number(manifest?.source?.port) !== 3306 ||
    manifest?.security?.decryptRoundTripPassed !== true
  ) {
    fail("BACKUP_NOT_VERIFIED_FOR_MAIN_LOCAL", {
      verified: manifest?.verified,
      restoreStatus: manifest?.restoreVerification?.status,
      sourceDb: manifest?.source?.database,
      sourcePort: manifest?.source?.port,
    });
  }
  const backupDir = path.dirname(manifestPath);
  const checksumPath = path.join(backupDir, "CHECKSUMS.sha256");
  if (!fs.existsSync(checksumPath)) fail("BACKUP_CHECKSUMS_FILE_MISSING");
  const lines = fs.readFileSync(checksumPath, "utf8").trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 10) fail("BACKUP_CHECKSUMS_INCOMPLETE");
  for (const line of lines) {
    const parts = line.split(/\s{2,}/);
    if (parts.length !== 2) fail("BACKUP_CHECKSUMS_FORMAT_INVALID");
    const [expectedHash, relFile] = parts;
    const fullPath = path.join(backupDir, relFile);
    if (!fs.existsSync(fullPath)) fail("BACKUP_FILE_MISSING", { file: relFile });
    const actualHash = crypto.createHash("sha256").update(fs.readFileSync(fullPath)).digest("hex");
    if (actualHash !== expectedHash.toLowerCase()) {
      fail("BACKUP_FILE_CHECKSUM_MISMATCH", { file: relFile });
    }
  }
  return {
    backupId: manifest.backupId,
    backupDir,
    verifiedAt: manifest.verifiedAt,
    verifiedFileCount: lines.length,
    baselineTableCount: manifest.inventorySummary?.tables ?? null,
  };
}

function getApprovedMigrationSpecs() {
  const specs = MIGRATIONS.filter((m) => ALLOWED_MIGRATION_IDS.includes(m.id));
  if (specs.length !== ALLOWED_MIGRATION_IDS.length) {
    fail("ALLOWLIST_SPECS_MISMATCH");
  }
  for (let i = 0; i < ALLOWED_MIGRATION_IDS.length; i += 1) {
    if (specs[i].id !== ALLOWED_MIGRATION_IDS[i]) fail("ALLOWLIST_ORDER_MISMATCH");
  }
  return specs;
}

function verifyMigrationChecksums(specs) {
  const verified = {};
  for (const spec of specs) {
    const sql = readAdditiveSql(spec.sqlPath);
    const expected = VERIFIED_SQL_SHA256[spec.id];
    if (!expected || sql.sha256 !== expected) {
      fail("SQL_CHECKSUM_MISMATCH", {
        migration: spec.id,
        filename: spec.filename,
        expected,
        actual: sql.sha256,
      });
    }
    verified[spec.id] = sql;
  }
  return verified;
}

function resolveMainTarget(e = process.env, { apply = false } = {}) {
  // Block Railway, cloud, and production runtimes unconditionally
  const forbiddenEnvKeys = [
    "RAILWAY_ENVIRONMENT",
    "RAILWAY_ENVIRONMENT_NAME",
    "RAILWAY_PROJECT_ID",
    "RAILWAY_SERVICE_NAME",
    "RAILWAY_PUBLIC_DOMAIN",
    "RAILWAY_PRIVATE_DOMAIN",
  ];
  for (const key of forbiddenEnvKeys) {
    if (e[key]) fail("RAILWAY_ENVIRONMENT_REJECTED", { key });
  }
  if (String(e.APP_ENV || "").toLowerCase() === "production" || String(e.NODE_ENV || "").toLowerCase() === "production") {
    fail("PRODUCTION_ENVIRONMENT_REJECTED");
  }
  if (e.MYSQL_URL || e.DATABASE_URL) {
    fail("REMOTE_CONNECTION_URL_REJECTED");
  }

  // Strict local main target confirmation
  if (e.LOCAL_MAIN_MIGRATION_TARGET !== "127.0.0.1:3306/personal_site") {
    fail("LOCAL_MAIN_TARGET_CONFIRMATION_REQUIRED");
  }
  const host = String(e.DB_HOST || "");
  if (!["127.0.0.1", "localhost"].includes(host)) {
    fail("NON_LOOPBACK_HOST_REJECTED", { host });
  }
  const port = Number(e.DB_PORT || 0);
  if (port !== 3306) {
    fail("MAIN_LOCAL_PORT_MUST_BE_3306", { port });
  }
  const database = String(e.DB_NAME || "");
  if (database !== "personal_site") {
    fail("MAIN_LOCAL_DATABASE_MUST_BE_PERSONAL_SITE", { database });
  }
  if (!e.DB_USER || !e.DB_PASSWORD) {
    fail("DB_CREDENTIALS_REQUIRED");
  }

  // Backup verification is required for both --check and --apply
  const backup = verifyBackupManifest(e.LOCAL_MAIN_BACKUP_MANIFEST);

  if (apply) {
    if (e.ALLOW_LOCAL_MAIN_MIGRATIONS !== "explicitly-approved") {
      fail("EXPLICIT_MAIN_MIGRATION_APPROVAL_REQUIRED");
    }
    if (e.LOCAL_MAIN_MAINTENANCE_CONFIRMED !== "yes") {
      fail("MAINTENANCE_CONFIRMATION_REQUIRED");
    }
  }

  return {
    host,
    port,
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    database,
    expectedDatadir: e.LOCAL_MAIN_EXPECTED_DATADIR || "C:\\ProgramData\\MySQL\\MySQL Server 8.0\\Data\\",
    backup,
  };
}

async function verifyMainServerIdentity(conn, target) {
  const [[row]] = await conn.query(
    "SELECT @@port AS serverPort, @@datadir AS datadir, DATABASE() AS databaseName, @@version AS version, @@hostname AS hostname",
  );
  if (
    !row ||
    Number(row.serverPort) !== 3306 ||
    String(row.databaseName) !== "personal_site" ||
    !String(row.version || "").startsWith("8.0.") ||
    path.resolve(String(row.datadir)) !== path.resolve(target.expectedDatadir)
  ) {
    fail("MAIN_SERVER_IDENTITY_MISMATCH", {
      expectedPort: 3306,
      actualPort: row?.serverPort,
      expectedDatabase: "personal_site",
      actualDatabase: row?.databaseName,
      version: row?.version,
    });
  }
  return row;
}

async function run() {
  const args = parseMainArgs();
  const specs = getApprovedMigrationSpecs();
  const verifiedSql = verifyMigrationChecksums(specs);
  const target = resolveMainTarget(process.env, { apply: args.apply });

  const conn = await mysql.createConnection({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    connectTimeout: 10000,
  });

  let lockAcquired = false;
  const results = [];
  try {
    const serverIdentity = await verifyMainServerIdentity(conn, target);
    const initialSnapshot = await readDbSnapshot(conn);

    // Confirm baseline is at least 55 tables and 008 is NOT installed
    if (initialSnapshot.tables.size < 55) {
      fail("UNEXPECTED_BASELINE_TABLE_COUNT", { actual: initialSnapshot.tables.size });
    }
    for (const deferredTable of ["journey_places", "journey_trip_places", "journey_photo_places"]) {
      if (initialSnapshot.tables.has(deferredTable)) {
        fail("UNEXPECTED_DEFERRED_008_TABLE_PRESENT", { table: deferredTable });
      }
    }

    if (args.apply) {
      const [[lock]] = await conn.query("SELECT GET_LOCK(?, 30) AS acquired", [LOCK_NAME]);
      if (!lock || Number(lock.acquired) !== 1) fail("MAIN_MIGRATION_LOCK_UNAVAILABLE");
      lockAcquired = true;
    }

    const planned = args.apply ? null : { tables: new Set(), history: new Set(), markers: new Set() };

    for (const spec of specs) {
      const sql = verifiedSql[spec.id];
      const statements = splitSqlStatements(sql.text);
      const before = await readDbSnapshot(conn);
      const pre = await runPreflight(conn, spec, before, planned);

      if (pre.status === "ALREADY_APPLIED") {
        const pf = await runStructuralPostflight(conn, spec, before.rowCounts, { requireMarkerAndHistory: true });
        results.push({
          id: spec.id,
          filename: spec.filename,
          sqlSha256: sql.sha256,
          preflight: "ALREADY_APPLIED",
          execution: "SKIPPED",
          postflight: "PASS",
          dataIntegrity: "PASS",
          schemaMarker: pf.markerStatus,
          finalStatus: "ALREADY_APPLIED",
          durationMs: 0,
          details: pf,
        });
        continue;
      }

      if (!args.apply) {
        for (const t of spec.newTables) planned.tables.add(t);
        planned.history.add(spec.filename);
        if (spec.marker) {
          planned.markers.add(`${spec.marker.table}:${spec.marker.version}/${spec.marker.revision}`);
        }
        results.push({
          id: spec.id,
          filename: spec.filename,
          sqlSha256: sql.sha256,
          statementCount: statements.length,
          preflight: "PASS",
          execution: "DRY_RUN_CHECK",
          postflight: "PENDING",
          dataIntegrity: "UNCHANGED",
          schemaMarker: spec.marker ? `${spec.marker.table}(planned:${spec.marker.label})` : "NONE_REQUIRED",
          finalStatus: "READY",
        });
        continue;
      }

      const t0 = Date.now();
      let stmtIdx = 0;
      try {
        for (const stmt of statements) {
          stmtIdx += 1;
          await conn.query(stmt);
        }
      } catch (err) {
        fail("MIGRATION_DDL_FAILED", {
          migration: spec.id,
          statementIndex: stmtIdx,
          mysqlCode: err.code || "DATABASE_ERROR",
          commitState: "unknown_or_partial_mysql_implicit_commit",
        });
      }

      // Structural postflight BEFORE writing singleton marker and migration history
      await runStructuralPostflight(conn, spec, before.rowCounts, { requireMarkerAndHistory: false });

      await conn.beginTransaction();
      try {
        if (spec.marker) {
          await conn.query(
            `INSERT INTO \`${spec.marker.table}\` (singleton_id, migration_version, application_revision) VALUES (?, ?, ?)`,
            [spec.marker.singletonId, spec.marker.version, spec.marker.revision],
          );
        }
        await conn.query("INSERT INTO schema_migrations (filename) VALUES (?)", [spec.filename]);
        await conn.commit();
      } catch (err) {
        await conn.rollback().catch(() => {});
        fail("MIGRATION_MARKER_OR_HISTORY_FAILED", {
          migration: spec.id,
          mysqlCode: err.code || "DATABASE_ERROR",
        });
      }

      // Final postflight WITH marker and history verified
      const finalPf = await runStructuralPostflight(conn, spec, before.rowCounts, { requireMarkerAndHistory: true });
      const durationMs = Date.now() - t0;

      results.push({
        id: spec.id,
        filename: spec.filename,
        sqlSha256: sql.sha256,
        statementCount: statements.length,
        preflight: "PASS",
        execution: "PASS",
        postflight: "PASS",
        dataIntegrity: "PASS",
        schemaMarker: finalPf.markerStatus,
        finalStatus: "PASS",
        durationMs,
        details: finalPf,
      });
    }

    const finalSnapshot = await readDbSnapshot(conn);
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: args.mode,
          deferredMigrations: ["008_journeystory_maps.sql"],
          serverIdentity,
          backup: target.backup,
          initialTableCount: initialSnapshot.tables.size,
          finalTableCount: finalSnapshot.tables.size,
          ddlRollbackNote: "MySQL DDL implicitly commits; recovery relies on verified backup restore.",
          results,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          code: err.code || "LOCAL_MAIN_MIGRATION_FAILED",
          details: err.details || {},
          completedResults: results,
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  } finally {
    if (lockAcquired) await conn.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => {});
    await conn.end();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error(JSON.stringify({ ok: false, code: err.code || "LOCAL_MAIN_MIGRATION_FAILED" }));
    process.exitCode = 1;
  });
}

module.exports = {
  ALLOWED_MIGRATION_IDS,
  VERIFIED_SQL_SHA256,
  parseMainArgs,
  verifyBackupManifest,
  getApprovedMigrationSpecs,
  verifyMigrationChecksums,
  resolveMainTarget,
};
