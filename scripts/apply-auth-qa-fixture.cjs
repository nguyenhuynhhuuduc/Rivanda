const fs = require('node:fs');
const mysql = require('mysql2/promise');
const DB = 'full_qa_theliems_restore_20261205';
const split = (text) => text.split(/\r?\n/).map((line) => line.replace(/--.*$/, '')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);
(async () => {
  const c = await mysql.createConnection({ host: '127.0.0.1', port: 3348, user: 'root', database: DB });
  try {
    const [[identity]] = await c.query('SELECT DATABASE() database_name, @@port port');
    if (identity.database_name !== DB || Number(identity.port) !== 3348) throw new Error('QA_IDENTITY_MISMATCH');
    const [existing] = await c.query("SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('auth_rate_limit_buckets','auth_session_registry')");
    if (existing.length) throw new Error('AUTH_SCHEMA_ALREADY_PARTIAL');
    for (const file of ['sql/planned/012_auth_persistence.sql', 'sql/planned/013_auth_session_security.sql']) {
      for (const statement of split(fs.readFileSync(file, 'utf8'))) await c.query(statement);
      if (file.includes('012')) await c.query('INSERT INTO auth_persistence_schema_state(singleton_id,migration_version,application_revision) VALUES(1,12,2)');
      if (file.includes('013')) await c.query('INSERT INTO auth_session_security_schema_state(singleton_id,migration_version,application_revision) VALUES(1,13,1)');
    }
    await c.query("INSERT INTO schema_migrations(filename) VALUES ('012_auth_persistence.sql'),('013_auth_session_security.sql')");
    console.log('AUTH_QA_SCHEMA_APPLIED');
  } finally { await c.end(); }
})().catch((error) => { console.error(error.code || error.message || 'AUTH_QA_SCHEMA_FAILED'); process.exitCode = 1; });
