/* Messenger 016 runner. QA and explicitly guarded Railway staging modes. */
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const mysql = require('mysql2/promise');
const FILE = '016_messenger_enhancements.sql';
const SQL = fs.readFileSync(path.join(__dirname, '..', 'sql', 'planned', FILE), 'utf8');
const SHA256 = crypto.createHash('sha256').update(SQL).digest('hex');
class GuardError extends Error { constructor(code, detail = {}) { super(code); this.code = code; Object.assign(this, detail); } }
const fail = (code, detail = {}) => { throw new GuardError(code, detail); };
function splitSql(text) { return text.split(/;\s*(?:\r?\n|$)/).map(s => s.replace(/^\s*(?:--[^\r\n]*(?:\r?\n|$))*\s*/g, '').trim()).filter(Boolean); }
function readReceipt(file) {
  if (!file || !path.isAbsolute(file) || !fs.existsSync(file)) fail('RAILWAY_BACKUP_RECEIPT_REQUIRED');
  let receipt;
  try { receipt = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail('RAILWAY_BACKUP_RECEIPT_INVALID'); }
  const age = Date.now() - Date.parse(receipt.verifiedAt || '');
  if (receipt.verified !== true || receipt.target?.project !== '7d5099dd-5623-41c5-a103-0b4fd61c6a27' || receipt.target?.environment !== 'staging' || receipt.target?.database !== 'railway' || receipt.databaseRestore !== 'PASS' || !receipt.database?.sha256 || !Number.isFinite(age) || age < 0 || age > 24 * 60 * 60 * 1000) fail('RAILWAY_BACKUP_RECEIPT_INVALID_OR_EXPIRED');
  return receipt;
}
function targetFromEnv(mode) {
  const e = process.env;
  if (mode === 'qa') {
    const port = Number(e.DB_PORT || 0), host = e.DB_HOST || '', database = e.DB_NAME || '';
    if (host !== '127.0.0.1' || port !== 3348 || !/^full_qa_theliems_/.test(database)) fail('QA_TARGET_REQUIRED');
    return { kind: 'qa', host, port, database, user: e.DB_USER || 'root', password: e.DB_PASSWORD || '' };
  }
  if (e.MESSENGER_016_TARGET !== 'railway-staging') fail('RAILWAY_TARGET_REQUIRED');
  if (e.RAILWAY_PROJECT_ID !== '7d5099dd-5623-41c5-a103-0b4fd61c6a27' || e.RAILWAY_ENVIRONMENT_NAME !== 'staging' || e.RAILWAY_SERVICE_NAME !== 'MySQL') fail('RAILWAY_TARGET_MISMATCH');
  const port = Number(e.DB_PORT || 0), host = e.DB_HOST || '';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) || !Number.isInteger(port) || port === 3306 || port < 1) fail('RAILWAY_TUNNEL_REQUIRED');
  if (e.DB_NAME !== 'railway') fail('RAILWAY_DATABASE_MISMATCH');
  if (e.MESSENGER_016_APP_STOPPED !== 'yes' || e.MESSENGER_016_WRITERS_STOPPED !== 'yes') fail('RAILWAY_MAINTENANCE_REQUIRED');
  if (e.MESSENGER_016_SQL_SHA256 !== SHA256) fail('SQL_CHECKSUM_MISMATCH');
  return { kind: 'railway-staging', host, port, database: e.DB_NAME, user: e.DB_USER, password: e.DB_PASSWORD, receipt: readReceipt(e.MESSENGER_016_BACKUP_RECEIPT) };
}
async function run() {
  const arg = process.argv[2];
  const isRailway = arg === '--railway-check' || arg === '--railway-apply';
  const apply = arg === '--apply' || arg === '--railway-apply';
  if (!apply && arg !== '--check' && !isRailway) return fail('INVALID_ARGUMENTS');
  const t = targetFromEnv(isRailway ? 'railway' : 'qa');
  const c = await mysql.createConnection({ host: t.host, port: t.port, user: t.user, password: t.password, database: t.database, connectTimeout: 10000 });
  try {
    const [[identity]] = await c.query('SELECT DATABASE() database_name, @@port port, @@datadir datadir');
    if (identity.database_name !== t.database || Number(identity.port) !== (t.kind === 'qa' ? 3348 : Number(process.env.MESSENGER_016_SERVER_PORT || 3306))) return fail('IDENTITY_MISMATCH');
    const [tables] = await c.query("SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('messages','conversations','conversation_members','conversation_hidden','message_requests')");
    const names = new Set(tables.map(r => r.TABLE_NAME));
    const [[history]] = await c.query('SELECT COUNT(*) count FROM schema_migrations WHERE filename=?', [FILE]);
    const [cols] = await c.query("SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='messages' AND column_name='reply_to_message_id'");
    const ready = names.has('conversation_hidden') && names.has('message_requests') && cols.length === 1;
    if (!apply && !ready && Number(history.count) > 0) return fail('PARTIAL_MIGRATION_MARKER');
    if (!apply || ready) { console.log(JSON.stringify({ mode: ready ? 'already-applied' : 'check', target: t.kind, database: t.database, port: t.port, sqlSha256: SHA256, ready, history: Number(history.count) })); return; }
    const lock = 'theliems:messenger:016';
    const [[got]] = await c.query('SELECT GET_LOCK(?,0) acquired', [lock]);
    if (Number(got.acquired) !== 1) return fail('MIGRATION_LOCK_BUSY');
    try {
      for (const statement of splitSql(SQL)) await c.query(statement);
      await c.query('INSERT INTO schema_migrations(filename) VALUES (?)', [FILE]);
    } finally { await c.query('SELECT RELEASE_LOCK(?)', [lock]); }
    console.log(JSON.stringify({ mode: 'apply', target: t.kind, database: t.database, port: t.port, sqlSha256: SHA256, ready: true, ddlRollback: 'not-supported-by-mysql-implicit-commit' }));
  } catch (e) { console.error(JSON.stringify({ code: e.code || 'MIGRATION_FAILED', ...(e.statementIndex ? { statementIndex: e.statementIndex } : {}), ...(e.commitState ? { commitState: e.commitState } : {}), sqlSha256: SHA256 })); process.exitCode = 1; }
  finally { await c.end(); }
}
run().catch(e => { console.error(JSON.stringify({ code: e.code || 'MIGRATION_FAILED' })); process.exitCode = 1; });
