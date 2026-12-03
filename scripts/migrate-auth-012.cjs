/*
 * Authentication migration 012 revision 2 — QA ONLY.
 * This runner deliberately refuses port 3306, production/staging envs,
 * missing backup receipts, unknown datadir, or unapproved maintenance.
 * It never loads .env/.env.local and never creates a database.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");

const ROOT = path.resolve(__dirname, "..");
const SQL_FILE = path.join(ROOT, "sql", "planned", "012_auth_persistence.sql");
const FILENAME = "012_auth_persistence.sql";
const VERSION = 12;
const REVISION = 2;
const TABLES = ["auth_registration_sessions", "auth_rate_limit_buckets", "auth_oauth_flows", "auth_persistence_schema_state"];

function fail(code, extra = {}) {
  const error = new Error(code);
  error.code = code;
  error.details = extra;
  throw error;
}

function args(argv) {
  const allowed = new Set(["--check", "--apply"]);
  if (argv.length !== 1 || !allowed.has(argv[0])) fail("INVALID_ARGUMENTS");
  return { apply: argv[0] === "--apply" };
}

function env() {
  const e = process.env;
  const port = Number(e.DB_PORT || 0);
  if (e.AUTH_QA_ONLY !== "1") fail("AUTH_QA_ONLY_REQUIRED");
  if (!e.DB_HOST || !["127.0.0.1", "localhost", "::1"].includes(e.DB_HOST)) fail("QA_HOST_MUST_BE_LOOPBACK");
  if (!Number.isInteger(port) || port < 1 || port === 3306) fail("QA_PORT_REJECTED");
  if (e.AUTH_QA_EXPECTED_PORT && Number(e.AUTH_QA_EXPECTED_PORT) !== port) fail("QA_PORT_MISMATCH");
  if (!/^auth_qa_[a-z0-9_-]+$/i.test(e.DB_NAME || "")) fail("QA_DATABASE_ALLOWLIST_REQUIRED");
  if (!e.AUTH_QA_EXPECTED_DATADIR) fail("QA_DATADIR_ALLOWLIST_REQUIRED");
  if (e.AUTH_012_APP_STOPPED !== "yes" || e.AUTH_012_WRITERS_STOPPED !== "yes") fail("MAINTENANCE_NOT_CONFIRMED");
  if (!e.AUTH_012_BACKUP_RECEIPT) fail("BACKUP_RECEIPT_REQUIRED");
  return { host: e.DB_HOST, port, user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME, expectedDatadir: e.AUTH_QA_EXPECTED_DATADIR, receipt: e.AUTH_012_BACKUP_RECEIPT };
}

function sqlText() {
  if (!fs.existsSync(SQL_FILE)) fail("SQL_FILE_MISSING");
  const text = fs.readFileSync(SQL_FILE, "utf8");
  const hash = crypto.createHash("sha256").update(text).digest("hex");
  if (/^\s*(DROP|TRUNCATE|DELETE)\b/im.test(text) || /^\s*INSERT\s+INTO/im.test(text)) fail("SQL_NOT_ADDITIVE");
  return { text, hash };
}

function receipt(pathName, sqlHash, target) {
  let value;
  try { value = JSON.parse(fs.readFileSync(pathName, "utf8")); } catch { fail("BACKUP_RECEIPT_UNREADABLE"); }
  if (value?.purpose !== "auth-012-qa" || value?.database !== target.database || value?.port === 3306 || value?.sqlSha256 !== sqlHash || !value?.backupSha256 || !value?.verifiedAt) fail("BACKUP_RECEIPT_MISMATCH");
  const expires = Date.parse(value.expiresAt || "");
  if (!Number.isFinite(expires) || expires <= Date.now()) fail("BACKUP_RECEIPT_EXPIRED");
}

function splitSql(text) {
  return text.split(/\r?\n/).map(line => line.replace(/--.*$/, "")).join("\n").split(";").map(s => s.trim()).filter(Boolean);
}

async function identity(connection, target) {
  const [[row]] = await connection.query("SELECT @@port AS port, @@datadir AS datadir, DATABASE() AS databaseName");
  if (Number(row.port) !== target.port || String(row.databaseName) !== target.database || path.resolve(String(row.datadir)) !== path.resolve(target.expectedDatadir)) fail("QA_SERVER_IDENTITY_MISMATCH");
}

async function tableState(connection) {
  const [tables] = await connection.query(
    "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','schema_migrations','auth_registration_sessions','auth_rate_limit_buckets','auth_oauth_flows','auth_persistence_schema_state')",
  );
  const names = new Set(tables.map(row => row.TABLE_NAME));
  const [columns] = await connection.query(
    "SELECT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='users' AND COLUMN_NAME='email_verified_at') OR TABLE_NAME LIKE 'auth_%')",
  );
  const columnNames = new Set(columns.map(row => `${row.TABLE_NAME}.${row.COLUMN_NAME}`));
  const [history] = names.has("schema_migrations") ? await connection.query("SELECT filename FROM schema_migrations WHERE filename=?", [FILENAME]) : [[]];
  const [marker] = names.has("auth_persistence_schema_state") ? await connection.query("SELECT singleton_id,migration_version,application_revision FROM auth_persistence_schema_state") : [[]];
  return { names, columnNames, history, marker };
}

function assertFresh(state) {
  if (!state.names.has("users") || !state.names.has("schema_migrations")) fail("BASE_SCHEMA_REQUIRED");
  const present = TABLES.filter(t => state.names.has(t));
  const usersColumn = state.columnNames.has("users.email_verified_at");
  if (present.length || usersColumn || state.history.length || state.marker.length) fail("PARTIAL_OR_ALREADY_APPLIED", { present, usersColumn, history: state.history.length, marker: state.marker.length });
}

async function postflight(connection) {
  const state = await tableState(connection);
  const missing = TABLES.filter(t => !state.names.has(t));
  if (missing.length || !state.columnNames.has("users.email_verified_at")) fail("POSTFLIGHT_SCHEMA_INCOMPLETE", { missing });
  const [fk] = await connection.query(
    "SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME='fk_auth_oauth_user'",
  );
  if (Number(fk[0]?.count) !== 1) fail("POSTFLIGHT_FK_MISSING");
  return { tables: TABLES.length, foreignKeys: Number(fk[0].count), history: state.history.length, marker: state.marker.length };
}

async function run() {
  const { apply } = args(process.argv.slice(2));
  const target = env();
  const sql = sqlText();
  receipt(target.receipt, sql.hash, target);
  const connection = await mysql.createConnection({ host: target.host, port: target.port, user: target.user, password: target.password, database: target.database, connectTimeout: 5000 });
  try {
    await identity(connection, target);
    const before = await tableState(connection);
    if (!apply) {
      console.log(JSON.stringify({ mode: "check", database: target.database, port: target.port, sqlSha256: sql.hash, tablesPresent: [...before.names].filter(t => TABLES.includes(t)), markerRows: before.marker.length, historyRows: before.history.length }));
      return;
    }
    assertFresh(before);
    for (const statement of splitSql(sql.text)) await connection.query(statement);
    const post = await postflight(connection);
    await connection.beginTransaction();
    await connection.query("INSERT INTO auth_persistence_schema_state(singleton_id,migration_version,application_revision) VALUES(1,?,?)", [VERSION, REVISION]);
    await connection.query("INSERT INTO schema_migrations(filename) VALUES(?)", [FILENAME]);
    await connection.commit();
    const final = await postflight(connection);
    if (final.marker !== 1 || final.history !== 1) fail("POSTFLIGHT_MARKER_INVALID", final);
    console.log(JSON.stringify({
      mode: "apply",
      database: target.database,
      port: target.port,
      sqlSha256: sql.hash,
      tables: final.tables,
      foreignKeys: final.foreignKeys,
      historyRows: final.history,
      markerRows: final.marker,
      marker: `${VERSION}/${REVISION}`,
    }));
  } catch (error) {
    try { await connection.rollback(); } catch { /* DDL may already have committed */ }
    console.error(JSON.stringify({ code: error.code || "AUTH_012_FAILED", message: error.message }));
    process.exitCode = 1;
  } finally { await connection.end(); }
}

run().catch(error => { console.error(JSON.stringify({ code: error.code || "AUTH_012_FAILED", message: error.message })); process.exitCode = 1; });
