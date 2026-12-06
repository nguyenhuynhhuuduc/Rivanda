/* AI Assistant migration 015 — isolated Full QA only. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");

const ROOT = path.resolve(__dirname, "..");
const FILE = "015_ai_assistant.sql";
const SQL_FILE = path.join(ROOT, "sql", "planned", FILE);
const TABLES = ["ai_assistant_settings", "ai_usage_buckets", "ai_feedback"];
const LOCK_NAME = "theliems.ai.015";

class GuardError extends Error { constructor(code) { super(code); this.code = code; } }
function fail(code) { throw new GuardError(code); }
function sqlText() {
  if (!fs.existsSync(SQL_FILE)) fail("AI_015_SQL_MISSING");
  const text = fs.readFileSync(SQL_FILE, "utf8");
  if (/^\s*(DROP|TRUNCATE|DELETE)\b/im.test(text)) fail("AI_015_NOT_ADDITIVE");
  return { text, hash: crypto.createHash("sha256").update(text).digest("hex") };
}
function splitSql(text) { return text.split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean); }
function readRailwayReceipt(file) {
  if (!file || !path.isAbsolute(file) || !fs.existsSync(file)) fail("AI_015_RAILWAY_BACKUP_RECEIPT_REQUIRED");
  let receipt;
  try { receipt = JSON.parse(fs.readFileSync(file, "utf8")); } catch { fail("AI_015_RAILWAY_BACKUP_RECEIPT_INVALID"); }
  const age = Date.now() - Date.parse(receipt.verifiedAt || "");
  if (
    receipt.verified !== true ||
    receipt.target?.project !== "7d5099dd-5623-41c5-a103-0b4fd61c6a27" ||
    receipt.target?.environment !== "staging" ||
    receipt.target?.database !== "railway" ||
    receipt.databaseRestore !== "PASS" ||
    receipt.mediaRestore !== "PASS" ||
    receipt.database?.tableCount !== 78 ||
    !receipt.database?.sha256 ||
    !receipt.media?.sha256 ||
    !Number.isFinite(age) ||
    age < 0 ||
    age > 24 * 60 * 60 * 1000
  ) fail("AI_015_RAILWAY_BACKUP_RECEIPT_INVALID_OR_EXPIRED");
  return receipt;
}

function qaTarget() {
  const e = process.env;
  if (e.AI_QA_ONLY !== "1") fail("AI_QA_ONLY_REQUIRED");
  if (!["127.0.0.1", "localhost", "::1"].includes(e.DB_HOST || "")) fail("AI_QA_HOST_REJECTED");
  const port = Number(e.DB_PORT || 0);
  if (!Number.isInteger(port) || port === 3306 || port < 1) fail("AI_QA_PORT_REJECTED");
  if (!/^full_qa_theliems_[a-z0-9_-]+$/i.test(e.DB_NAME || "")) fail("AI_QA_DATABASE_REJECTED");
  if (e.AI_QA_BACKUP_CONFIRMED !== "yes") fail("AI_QA_BACKUP_CONFIRMATION_REQUIRED");
  return { host: e.DB_HOST, port, expectedPort: port, user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME };
}
function railwayTarget(sqlHash) {
  const e = process.env;
  if (e.AI_015_TARGET !== "railway-staging") fail("AI_015_RAILWAY_TARGET_REQUIRED");
  if (e.RAILWAY_PROJECT_ID !== "7d5099dd-5623-41c5-a103-0b4fd61c6a27" || e.RAILWAY_ENVIRONMENT_NAME !== "staging" || e.RAILWAY_SERVICE_NAME !== "MySQL") fail("AI_015_RAILWAY_TARGET_MISMATCH");
  if (!["127.0.0.1", "localhost", "::1"].includes(e.DB_HOST || "")) fail("AI_015_RAILWAY_TUNNEL_REQUIRED");
  const port = Number(e.DB_PORT || 0);
  if (!Number.isInteger(port) || port === 3306 || port < 1) fail("AI_015_RAILWAY_TUNNEL_PORT_REJECTED");
  if (e.DB_NAME !== "railway") fail("AI_015_RAILWAY_DATABASE_MISMATCH");
  if (e.AI_015_MAINTENANCE_CONFIRMED !== "yes" || e.AI_015_APP_STOPPED !== "yes" || e.AI_015_WRITERS_STOPPED !== "yes") fail("AI_015_MAINTENANCE_REQUIRED");
  if (e.AI_015_SQL_SHA256 !== sqlHash) fail("AI_015_SQL_CHECKSUM_MISMATCH");
  return { host: e.DB_HOST, port, expectedPort: 3306, user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME, backup: readRailwayReceipt(e.AI_015_BACKUP_RECEIPT) };
}
async function state(c) {
  const [tables] = await c.query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()");
  const names = new Set(tables.map((row) => row.TABLE_NAME));
  const [history] = names.has("schema_migrations") ? await c.query("SELECT filename FROM schema_migrations WHERE filename=?", [FILE]) : [[]];
  return { names, history };
}
async function identity(c, t) {
  const [[row]] = await c.query("SELECT @@port AS server_port, DATABASE() AS database_name");
  if (!row || Number(row.server_port) !== t.expectedPort || row.database_name !== t.database) fail("AI_QA_IDENTITY_MISMATCH");
}
async function postflight(c, sqlHash) {
  const s = await state(c);
  const missing = TABLES.filter((table) => !s.names.has(table));
  if (missing.length || s.history.length !== 1) fail("AI_015_POSTFLIGHT_INCOMPLETE");
  const [[fk]] = await c.query("SELECT COUNT(*) AS count FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME IN (?,?,?)", TABLES);
  if (Number(fk.count) !== 2) fail("AI_015_FK_COUNT_MISMATCH");
  return { tables: TABLES.length, foreignKeys: Number(fk.count), history: s.history.length, sqlSha256: sqlHash };
}
async function run() {
  const mode = process.argv[2];
  const railway = mode === "--railway-check" || mode === "--railway-apply";
  if (!railway && mode !== "--check" && mode !== "--apply") fail("AI_015_ARGUMENT_REQUIRED");
  const sql = sqlText();
  const t = railway ? railwayTarget(sql.hash) : qaTarget();
  const apply = mode === "--apply" || mode === "--railway-apply";
  const c = await mysql.createConnection({ host: t.host, port: t.port, user: t.user, password: t.password, database: t.database, connectTimeout: 10000 });
  let locked = false;
  try {
    await identity(c, t);
    const before = await state(c);
    const present = TABLES.filter((table) => before.names.has(table));
    if (present.length === TABLES.length && before.history.length === 1) {
      console.log(JSON.stringify({ mode: "already-applied", database: t.database, port: t.port, ...await postflight(c, sql.hash) }));
      return;
    }
    if (present.length || before.history.length) fail("AI_015_PARTIAL_STATE");
    if (!apply) {
      console.log(JSON.stringify({ mode: "check", target: railway ? "railway-staging" : "qa", database: t.database, port: t.port, sqlSha256: sql.hash, backupConfirmed: railway ? true : undefined }));
      return;
    }
    const [[lock]] = await c.query("SELECT GET_LOCK(?,30) AS acquired", [LOCK_NAME]);
    if (!lock || Number(lock.acquired) !== 1) fail("AI_015_LOCK_UNAVAILABLE");
    locked = true;
    const lockedState = await state(c);
    if (TABLES.some((table) => lockedState.names.has(table)) || lockedState.history.length) fail("AI_015_STATE_CHANGED_AFTER_CHECK");
    let index = 0;
    try { for (const statement of splitSql(sql.text)) { index += 1; await c.query(statement); } }
    catch (error) { const wrapped = new GuardError("AI_015_DDL_FAILED"); wrapped.statementIndex = index; wrapped.commitState = "unknown_or_partial"; wrapped.cause = error.code || "DATABASE_ERROR"; throw wrapped; }
    try { await c.query("INSERT INTO schema_migrations(filename) VALUES (?)", [FILE]); }
    catch (error) { const wrapped = new GuardError("AI_015_MARKER_FAILED"); wrapped.commitState = "unknown_or_partial"; wrapped.cause = error.code || "DATABASE_ERROR"; throw wrapped; }
    console.log(JSON.stringify({ mode: "apply", database: t.database, port: t.port, ...(await postflight(c, sql.hash)), ddlRollback: "not-supported-by-mysql-implicit-commit" }));
  } finally {
    if (locked) await c.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => {});
    await c.end();
  }
}
run().catch((error) => { console.error(JSON.stringify({ code: error.code || "AI_015_FAILED", ...(error.statementIndex ? { statementIndex: error.statementIndex } : {}), ...(error.commitState ? { commitState: error.commitState } : {}) })); process.exitCode = 1; });
