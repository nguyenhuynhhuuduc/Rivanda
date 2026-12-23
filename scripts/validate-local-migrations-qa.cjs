/* Local Migration QA Validation Runner (012 -> 016, optional 008).
 * Strictly QA ONLY: refuses port 3306, refuses database "personal_site",
 * never loads .env/.env.local, enforces preflight + structural postflight +
 * marker/history ordering, and fails closed on any drift or error.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");

const ROOT = path.resolve(__dirname, "..");
const LOCK_NAME = "theliems.local.migration.qa.v1";

const PRESERVED_TABLES = [
  "users",
  "photos",
  "posts",
  "trips",
  "albums",
  "messages",
  "conversations",
  "community_posts",
  "activity_logs",
  "cyber_virtual_ips",
  "home_settings",
  "home_sections",
];

const MIGRATIONS = [
  {
    id: "008",
    optionalDeferredByDefault: true,
    filename: "008_journeystory_maps.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "008_journeystory_maps.sql"),
    requiresTables: ["users", "trips", "photos", "schema_migrations"],
    requiresHistory: [],
    newTables: ["journey_places", "journey_trip_places", "journey_photo_places"],
    expectedNewFks: 5,
    expectedNewChecks: 2,
    marker: null,
  },
  {
    id: "012",
    optionalDeferredByDefault: false,
    filename: "012_auth_persistence.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "012_auth_persistence.sql"),
    requiresTables: ["users", "schema_migrations"],
    requiresHistory: [],
    requiredAbsentColumns: [["users", "email_verified_at"]],
    requiredPresentColumnsAfter: [["users", "email_verified_at"]],
    newTables: [
      "auth_registration_sessions",
      "auth_rate_limit_buckets",
      "auth_oauth_flows",
      "auth_persistence_schema_state",
    ],
    expectedNewFks: 1,
    expectedNewChecks: 14,
    marker: {
      table: "auth_persistence_schema_state",
      singletonId: 1,
      version: 12,
      revision: 2,
      label: "12/2",
    },
  },
  {
    id: "013",
    optionalDeferredByDefault: false,
    filename: "013_auth_session_security.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "013_auth_session_security.sql"),
    requiresTables: [
      "users",
      "schema_migrations",
      "auth_oauth_flows",
      "auth_persistence_schema_state",
    ],
    requiresHistory: ["012_auth_persistence.sql"],
    requiresMarker: { table: "auth_persistence_schema_state", version: 12, revision: 2 },
    newTables: [
      "auth_session_registry",
      "auth_reauth_grants",
      "auth_session_security_schema_state",
    ],
    expectedNewFks: 3,
    expectedNewChecks: 5,
    expectedOauthPurposeReauth: true,
    marker: {
      table: "auth_session_security_schema_state",
      singletonId: 1,
      version: 13,
      revision: 1,
      label: "13/1",
    },
  },
  {
    id: "014",
    optionalDeferredByDefault: false,
    filename: "014_community_connections.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "014_community_connections.sql"),
    requiresTables: ["users", "messages", "schema_migrations"],
    requiresHistory: [],
    newTables: [
      "community_privacy_settings",
      "community_blocks",
      "community_message_reports",
      "community_chat_rate_limits",
      "stranger_chat_sessions",
      "stranger_chat_participants",
      "stranger_chat_messages",
      "stranger_chat_reports",
      "stranger_chat_moderation_rules",
      "stranger_chat_violations",
      "stranger_chat_penalties",
      "stranger_chat_report_evidence",
    ],
    expectedNewFks: 24,
    expectedNewChecks: null,
    marker: null,
  },
  {
    id: "015",
    optionalDeferredByDefault: false,
    filename: "015_ai_assistant.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "015_ai_assistant.sql"),
    requiresTables: ["users", "schema_migrations"],
    requiresHistory: [],
    newTables: ["ai_assistant_settings", "ai_usage_buckets", "ai_feedback"],
    expectedNewFks: 2,
    expectedNewChecks: 4,
    marker: null,
  },
  {
    id: "016",
    optionalDeferredByDefault: false,
    filename: "016_messenger_enhancements.sql",
    sqlPath: path.join(ROOT, "sql", "planned", "016_messenger_enhancements.sql"),
    requiresTables: ["users", "conversations", "conversation_members", "messages", "schema_migrations"],
    requiresHistory: [],
    requiredAbsentColumns: [["messages", "reply_to_message_id"]],
    requiredPresentColumnsAfter: [["messages", "reply_to_message_id"]],
    newTables: ["conversation_hidden", "message_requests"],
    expectedNewFks: 5, // 2 on conversation_hidden + 3 on message_requests; +1 fk_messages_reply_to checked separately
    expectedExtraFkNames: ["fk_messages_reply_to"],
    expectedNewChecks: 1,
    marker: null,
  },
];

class GuardError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.code = code;
    this.details = details;
  }
}

function fail(code, details = {}) {
  throw new GuardError(code, details);
}

function parseArgs(argv = process.argv.slice(2)) {
  const mode = argv[0];
  if (mode !== "--check" && mode !== "--apply") {
    fail("INVALID_ARGUMENTS", { usage: "--check | --apply [--include-008]" });
  }
  const include008 = argv.includes("--include-008");
  return { apply: mode === "--apply", mode: mode.slice(2), include008 };
}

function resolveQaTarget(e = process.env) {
  if (e.LOCAL_MIGRATION_QA_ONLY !== "1") fail("LOCAL_MIGRATION_QA_ONLY_REQUIRED");
  if (!["127.0.0.1", "localhost", "::1"].includes(e.DB_HOST || "")) fail("QA_HOST_MUST_BE_LOOPBACK");
  const port = Number(e.DB_PORT || 0);
  if (!Number.isInteger(port) || port === 3306 || port < 1 || port > 65535) fail("QA_PORT_REJECTED", { port });
  const dbName = String(e.DB_NAME || "");
  if (dbName.toLowerCase() === "personal_site" || !/^personal_site_migration_qa[a-z0-9_-]*$/i.test(dbName)) {
    fail("QA_DATABASE_ALLOWLIST_REQUIRED", { database: dbName });
  }
  if (e.LOCAL_MIGRATION_QA_BACKUP_VERIFIED !== "yes") fail("QA_BACKUP_VERIFICATION_REQUIRED");
  const expectedDatadir = String(e.LOCAL_MIGRATION_QA_EXPECTED_DATADIR || "").trim();
  if (!expectedDatadir) fail("QA_DATADIR_REQUIRED");
  if (/\\programdata\\mysql\\/i.test(path.resolve(expectedDatadir))) {
    fail("QA_MAIN_MYSQL_DATADIR_REJECTED");
  }
  if (!e.DB_USER || !e.DB_PASSWORD) fail("QA_CREDENTIALS_REQUIRED");
  return {
    host: e.DB_HOST,
    port,
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    database: dbName,
    expectedDatadir,
  };
}

function readAdditiveSql(sqlPath) {
  if (!fs.existsSync(sqlPath)) fail("SQL_FILE_MISSING", { sqlPath });
  const text = fs.readFileSync(sqlPath, "utf8");
  if (/^\s*(DROP\s+TABLE|DROP\s+DATABASE|TRUNCATE|DELETE\s+FROM|INSERT\s+INTO)\b/im.test(text)) {
    fail("SQL_NOT_PURELY_ADDITIVE", { sqlPath });
  }
  const sha256 = crypto.createHash("sha256").update(text).digest("hex");
  return { text, sha256 };
}

function splitSqlStatements(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*--.*$/g, ""))
    .join("\n")
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function verifyServerIdentity(conn, target) {
  const [[row]] = await conn.query(
    "SELECT @@port AS serverPort, @@datadir AS datadir, DATABASE() AS databaseName, @@version AS version",
  );
  if (
    !row ||
    Number(row.serverPort) !== target.port ||
    Number(row.serverPort) === 3306 ||
    String(row.databaseName) !== target.database ||
    String(row.databaseName).toLowerCase() === "personal_site" ||
    path.resolve(String(row.datadir)) !== path.resolve(target.expectedDatadir)
  ) {
    fail("QA_SERVER_IDENTITY_MISMATCH", {
      expectedPort: target.port,
      actualPort: row?.serverPort,
      expectedDatabase: target.database,
      actualDatabase: row?.databaseName,
    });
  }
  return row;
}

async function readDbSnapshot(conn) {
  const [tableRows] = await conn.query(
    "SELECT TABLE_NAME, ENGINE FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'",
  );
  const tables = new Map(tableRows.map((r) => [r.TABLE_NAME, r.ENGINE]));
  const [histRows] = tables.has("schema_migrations")
    ? await conn.query("SELECT filename FROM schema_migrations")
    : [[]];
  const history = new Set(histRows.map((r) => r.filename));
  const rowCounts = {};
  for (const t of PRESERVED_TABLES) {
    if (tables.has(t)) {
      const [[c]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
      rowCounts[t] = Number(c.c);
    }
  }
  return { tables, history, rowCounts };
}

async function hasColumn(conn, table, column) {
  const [rows] = await conn.query(
    "SELECT COLUMN_TYPE FROM information_schema.columns WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    [table, column],
  );
  return rows[0] || null;
}

async function runPreflight(conn, spec, snapshot, planned = null) {
  for (const reqTable of spec.requiresTables) {
    const satisfiedByPlan = planned && planned.tables.has(reqTable);
    if (snapshot.tables.get(reqTable) !== "InnoDB" && !satisfiedByPlan) {
      fail("PREFLIGHT_BASE_TABLE_REQUIRED", { migration: spec.id, table: reqTable });
    }
  }
  for (const reqHist of spec.requiresHistory || []) {
    const satisfiedByPlan = planned && planned.history.has(reqHist);
    if (!snapshot.history.has(reqHist) && !satisfiedByPlan) {
      fail("PREFLIGHT_DEPENDENCY_HISTORY_MISSING", { migration: spec.id, required: reqHist });
    }
  }
  if (spec.requiresMarker) {
    const plannedKey = `${spec.requiresMarker.table}:${spec.requiresMarker.version}/${spec.requiresMarker.revision}`;
    const satisfiedByPlan = planned && planned.markers.has(plannedKey);
    if (!satisfiedByPlan) {
      const [mRows] = await conn.query(
        `SELECT singleton_id, migration_version, application_revision FROM \`${spec.requiresMarker.table}\``,
      );
      const valid =
        mRows.length === 1 &&
        Number(mRows[0].singleton_id) === 1 &&
        Number(mRows[0].migration_version) === spec.requiresMarker.version &&
        Number(mRows[0].application_revision) === spec.requiresMarker.revision;
      if (!valid) {
        fail("PREFLIGHT_DEPENDENCY_MARKER_MISSING", { migration: spec.id, markerTable: spec.requiresMarker.table });
      }
    }
  }

  const presentNewTables = spec.newTables.filter((t) => snapshot.tables.has(t));
  const presentCols = [];
  for (const [t, col] of spec.requiredAbsentColumns || []) {
    if (await hasColumn(conn, t, col)) presentCols.push(`${t}.${col}`);
  }
  const hasHistory = snapshot.history.has(spec.filename);
  const allNewPresent =
    presentNewTables.length === spec.newTables.length &&
    presentCols.length === (spec.requiredAbsentColumns || []).length;

  if (allNewPresent && hasHistory) {
    return { status: "ALREADY_APPLIED", presentNewTables, hasHistory };
  }
  if (presentNewTables.length > 0 || presentCols.length > 0 || hasHistory) {
    fail("PREFLIGHT_PARTIAL_STATE", {
      migration: spec.id,
      presentNewTables,
      presentCols,
      hasHistory,
    });
  }
  return { status: "READY" };
}

async function runStructuralPostflight(conn, spec, beforeRowCounts, { requireMarkerAndHistory }) {
  const after = await readDbSnapshot(conn);
  const missingTables = spec.newTables.filter((t) => after.tables.get(t) !== "InnoDB");
  if (missingTables.length) {
    fail("POSTFLIGHT_TABLES_MISSING", { migration: spec.id, missingTables });
  }
  for (const [t, col] of spec.requiredPresentColumnsAfter || []) {
    if (!(await hasColumn(conn, t, col))) {
      fail("POSTFLIGHT_COLUMN_MISSING", { migration: spec.id, column: `${t}.${col}` });
    }
  }
  if (spec.expectedOauthPurposeReauth) {
    const colInfo = await hasColumn(conn, "auth_oauth_flows", "purpose");
    if (!colInfo || !String(colInfo.COLUMN_TYPE).includes("'reauth'")) {
      fail("POSTFLIGHT_OAUTH_PURPOSE_MISSING_REAUTH", { migration: spec.id, columnType: colInfo?.COLUMN_TYPE });
    }
  }

  const placeholders = spec.newTables.map(() => "?").join(",");
  const [[fkRow]] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.referential_constraints WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME IN (${placeholders})`,
    spec.newTables,
  );
  if (Number(fkRow.c) !== spec.expectedNewFks) {
    fail("POSTFLIGHT_FK_COUNT_MISMATCH", {
      migration: spec.id,
      expected: spec.expectedNewFks,
      actual: Number(fkRow.c),
    });
  }
  let extraFksVerified = 0;
  for (const fkName of spec.expectedExtraFkNames || []) {
    const [[efk]] = await conn.query(
      "SELECT COUNT(*) AS c FROM information_schema.referential_constraints WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = ?",
      [fkName],
    );
    if (Number(efk.c) !== 1) fail("POSTFLIGHT_EXTRA_FK_MISSING", { migration: spec.id, fkName });
    extraFksVerified += 1;
  }

  let checkCount = null;
  if (spec.expectedNewChecks !== null) {
    const [[ckRow]] = await conn.query(
      `SELECT COUNT(*) AS c FROM information_schema.table_constraints WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME IN (${placeholders}) AND CONSTRAINT_TYPE = 'CHECK'`,
      spec.newTables,
    );
    checkCount = Number(ckRow.c);
    if (checkCount !== spec.expectedNewChecks) {
      fail("POSTFLIGHT_CHECK_COUNT_MISMATCH", {
        migration: spec.id,
        expected: spec.expectedNewChecks,
        actual: checkCount,
      });
    }
  }

  // Verify existing data preservation (zero unexpected row count changes!)
  const changedCounts = [];
  for (const [table, prevCount] of Object.entries(beforeRowCounts)) {
    if (after.rowCounts[table] !== prevCount) {
      changedCounts.push({ table, before: prevCount, after: after.rowCounts[table] });
    }
  }
  if (changedCounts.length > 0) {
    fail("POSTFLIGHT_DATA_ROW_COUNT_CHANGED", { migration: spec.id, changedCounts });
  }

  let markerStatus = "NONE_REQUIRED";
  let historyVerified = false;
  if (requireMarkerAndHistory) {
    if (spec.marker) {
      const [mRows] = await conn.query(
        `SELECT singleton_id, migration_version, application_revision FROM \`${spec.marker.table}\``,
      );
      const valid =
        mRows.length === 1 &&
        Number(mRows[0].singleton_id) === spec.marker.singletonId &&
        Number(mRows[0].migration_version) === spec.marker.version &&
        Number(mRows[0].application_revision) === spec.marker.revision;
      if (!valid) {
        fail("POSTFLIGHT_MARKER_INVALID", { migration: spec.id, markerTable: spec.marker.table, rows: mRows });
      }
      markerStatus = `${spec.marker.table}(${spec.marker.singletonId},${spec.marker.version},${spec.marker.revision})`;
    }
    if (!after.history.has(spec.filename)) {
      fail("POSTFLIGHT_HISTORY_MISSING", { migration: spec.id, filename: spec.filename });
    }
    historyVerified = true;
  }

  return {
    tableCountAfter: after.tables.size,
    newTablesVerified: spec.newTables.length,
    newFksVerified: Number(fkRow.c) + extraFksVerified,
    newChecksVerified: checkCount,
    markerStatus,
    historyVerified,
    preservedTablesChecked: Object.keys(beforeRowCounts).length,
  };
}

async function run() {
  const args = parseArgs();
  const target = resolveQaTarget();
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
    const serverIdentity = await verifyServerIdentity(conn, target);
    const initialSnapshot = await readDbSnapshot(conn);

    if (args.apply) {
      const [[lock]] = await conn.query("SELECT GET_LOCK(?, 30) AS acquired", [LOCK_NAME]);
      if (!lock || Number(lock.acquired) !== 1) fail("QA_MIGRATION_LOCK_UNAVAILABLE");
      lockAcquired = true;
    }

    const planned = args.apply ? null : { tables: new Set(), history: new Set(), markers: new Set() };

    for (const spec of MIGRATIONS) {
      if (spec.optionalDeferredByDefault && !args.include008) {
        results.push({
          id: spec.id,
          filename: spec.filename,
          preflight: "DEFERRED",
          execution: "SKIPPED",
          postflight: "N/A",
          dataIntegrity: "UNCHANGED",
          schemaMarker: "NONE_REQUIRED",
          finalStatus: "DEFERRED",
          reason: "PROPOSED / NOT APPLIED draft with zero Admin CRUD writers; journeyPlaces() safely handles absence.",
        });
        continue;
      }

      const sql = readAdditiveSql(spec.sqlPath);
      const statements = splitSqlStatements(sql.text);
      const before = await readDbSnapshot(conn);
      const pre = await runPreflight(conn, spec, before, planned);

      if (pre.status === "ALREADY_APPLIED") {
        const pf = await runStructuralPostflight(conn, spec, before.rowCounts, { requireMarkerAndHistory: true });
        results.push({
          id: spec.id,
          filename: spec.filename,
          sqlSha256: sql.sha256,
          statementCount: statements.length,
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

      // Structural postflight BEFORE writing marker or history
      await runStructuralPostflight(conn, spec, before.rowCounts, { requireMarkerAndHistory: false });

      // Write singleton marker (if applicable) + schema_migrations inside a transaction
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
          include008: args.include008,
          serverIdentity,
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
          code: err.code || "LOCAL_MIGRATION_QA_FAILED",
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
    console.error(JSON.stringify({ ok: false, code: err.code || "LOCAL_MIGRATION_QA_FAILED" }));
    process.exitCode = 1;
  });
}

module.exports = {
  MIGRATIONS,
  PRESERVED_TABLES,
  parseArgs,
  resolveQaTarget,
  readAdditiveSql,
  splitSqlStatements,
  readDbSnapshot,
  runPreflight,
  runStructuralPostflight,
};
