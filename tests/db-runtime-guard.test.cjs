const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.resolve('src/lib/db.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } },
).outputText;

function loadDb(env) {
  const exports = {};
  const fakePool = {
    query: async () => [[{ port: Number(env.DB_PORT), database: env.DB_NAME }]],
  };
  vm.runInNewContext(source, {
    exports,
    require: id => id === 'mysql2/promise' ? { createPool: () => fakePool } : require(id),
    process: { env },
    globalThis: {},
  });
  return exports;
}

test('QA DB guard rejects the website DB before creating a pool', () => {
  assert.throws(
    () => loadDb({ APP_ENV: 'qa', DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_NAME: 'personal_site' }),
    /QA_DATABASE_TARGET_REJECTED/,
  );
});

test('QA DB guard accepts the allowlisted target and verifies server identity internally', async () => {
  const db = loadDb({ APP_ENV: 'qa', DB_HOST: '127.0.0.1', DB_PORT: '3328', DB_NAME: 'auth_qa_fixture' });
  await assert.doesNotReject(db.verifyQaDatabaseIdentity());
});

test('Full Website QA guard rejects the Auth QA namespace', () => {
  assert.throws(
    () => loadDb({ APP_ENV: 'full-qa', DB_HOST: '127.0.0.1', DB_PORT: '3328', DB_NAME: 'auth_qa_fixture' }),
    /QA_DATABASE_TARGET_REJECTED/,
  );
});

test('Full Website QA guard accepts only the isolated target', async () => {
  const db = loadDb({ APP_ENV: 'full-qa', DB_HOST: '127.0.0.1', DB_PORT: '3338', DB_NAME: 'full_qa_theliems_fixture' });
  await assert.doesNotReject(db.verifyQaDatabaseIdentity());
});
