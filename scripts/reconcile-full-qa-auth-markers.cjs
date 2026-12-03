const mysql = require('mysql2/promise');

function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}

function targetFromEnv() {
  const e = process.env;
  if (process.argv.length !== 3 || !['--check', '--apply'].includes(process.argv[2])) fail('INVALID_ARGUMENTS');
  if (e.FULL_QA_RECONCILE_APPROVED !== 'yes') fail('FULL_QA_RECONCILE_APPROVAL_REQUIRED');
  if (e.ALLOW_DATABASE_MIGRATIONS !== 'explicitly-approved') fail('EXPLICIT_MIGRATION_APPROVAL_REQUIRED');
  if (!['127.0.0.1', 'localhost', '::1'].includes(e.DB_HOST || '') || Number(e.DB_PORT) !== 3338) fail('FULL_QA_TARGET_REJECTED');
  if (!/^full_qa_theliems_[a-z0-9_-]+$/i.test(e.DB_NAME || '')) fail('FULL_QA_DATABASE_REJECTED');
  return { host: e.DB_HOST, port: 3338, user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME, apply: process.argv[2] === '--apply' };
}

async function readState(connection) {
  const [tables] = await connection.query(
    "SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','schema_migrations','auth_registration_sessions','auth_rate_limit_buckets','auth_oauth_flows','auth_persistence_schema_state','auth_session_registry','auth_reauth_grants','auth_session_security_schema_state')",
  );
  const names = new Set(tables.map((row) => row.TABLE_NAME));
  const [columns] = await connection.query(
    "SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='users' AND COLUMN_NAME='email_verified_at') OR (TABLE_NAME='auth_oauth_flows' AND COLUMN_NAME IN ('purpose','user_id','session_hash')))",
  );
  const columnSet = new Set(columns.map((row) => `${row.TABLE_NAME}.${row.COLUMN_NAME}`));
  const [markers12] = await connection.query('SELECT singleton_id,migration_version,application_revision FROM auth_persistence_schema_state');
  const [markers13] = await connection.query('SELECT singleton_id,migration_version,application_revision FROM auth_session_security_schema_state');
  const [history] = await connection.query("SELECT filename FROM schema_migrations WHERE filename IN ('012_auth_persistence.sql','013_auth_session_security.sql') ORDER BY filename");
  const [[fk12]] = await connection.query("SELECT COUNT(*) AS count FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME='fk_auth_oauth_user'");
  const [[fk13]] = await connection.query("SELECT COUNT(*) AS count FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME IN ('fk_auth_session_user','fk_auth_reauth_user','fk_auth_reauth_session')");
  const [[temp]] = await connection.query('SELECT (SELECT COUNT(*) FROM auth_registration_sessions) AS registrations, (SELECT COUNT(*) FROM auth_rate_limit_buckets) AS rate_limits, (SELECT COUNT(*) FROM auth_oauth_flows) AS oauth_flows, (SELECT COUNT(*) FROM auth_session_registry) AS sessions, (SELECT COUNT(*) FROM auth_reauth_grants) AS reauth_grants');
  return { names, columnSet, markers12, markers13, history, fk12: Number(fk12.count), fk13: Number(fk13.count), temp };
}

function assertContract(state) {
  const required = ['users','schema_migrations','auth_registration_sessions','auth_rate_limit_buckets','auth_oauth_flows','auth_persistence_schema_state','auth_session_registry','auth_reauth_grants','auth_session_security_schema_state'];
  if (required.some((name) => !state.names.has(name))) fail('FULL_QA_AUTH_TABLES_MISSING');
  for (const key of ['users.email_verified_at','auth_oauth_flows.purpose','auth_oauth_flows.user_id','auth_oauth_flows.session_hash']) if (!state.columnSet.has(key)) fail('FULL_QA_AUTH_COLUMNS_MISSING');
  if (state.markers12.length > 1 || state.markers13.length > 1) fail('FULL_QA_AUTH_MARKER_DUPLICATE');
  if (state.markers12.length === 1 && (Number(state.markers12[0].migration_version) !== 12 || Number(state.markers12[0].application_revision) !== 2)) fail('FULL_QA_AUTH_MARKER_012_INVALID');
  if (state.markers13.length === 1 && (Number(state.markers13[0].migration_version) !== 13 || Number(state.markers13[0].application_revision) !== 1)) fail('FULL_QA_AUTH_MARKER_013_INVALID');
  if (state.fk12 !== 1 || state.fk13 !== 3) fail('FULL_QA_AUTH_FK_INVALID');
  if (Object.values(state.temp).some((value) => Number(value) !== 0)) fail('FULL_QA_AUTH_TEMP_DATA_PRESENT');
}

async function main() {
  const target = targetFromEnv();
  const connection = await mysql.createConnection({ host: target.host, port: target.port, user: target.user, password: target.password, database: target.database, connectTimeout: 10000 });
  try {
    const [[identity]] = await connection.query('SELECT @@port AS port,DATABASE() AS database_name');
    if (Number(identity.port) !== 3338 || identity.database_name !== target.database) fail('FULL_QA_IDENTITY_REJECTED');
    const before = await readState(connection);
    assertContract(before);
    if (!target.apply) {
      console.log(JSON.stringify({ mode: 'check', database: target.database, port: 3338, marker12: before.markers12.length, marker13: before.markers13.length, history: before.history.length }));
      return;
    }
    await connection.beginTransaction();
    try {
      if (before.markers12.length === 0) await connection.query('INSERT INTO auth_persistence_schema_state(singleton_id,migration_version,application_revision) VALUES(1,12,2)');
      if (before.markers13.length === 0) await connection.query('INSERT INTO auth_session_security_schema_state(singleton_id,migration_version,application_revision) VALUES(1,13,1)');
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
    const after = await readState(connection);
    assertContract(after);
    if (after.markers12.length !== 1 || after.markers13.length !== 1) fail('FULL_QA_AUTH_MARKER_POSTFLIGHT_FAILED');
    console.log(JSON.stringify({ mode: 'apply', database: target.database, port: 3338, marker12: '12/2', marker13: '13/1', historyRows: after.history.length }));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`FULL_QA_AUTH_RECONCILE=FAIL CODE=${error.code || 'UNKNOWN'}`);
  process.exitCode = 1;
});
