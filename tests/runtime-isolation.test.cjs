const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadRuntime(appEnv) {
  const source = ts.transpileModule(
    fs.readFileSync(path.resolve('src/lib/runtime.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } },
  ).outputText;
  const exports = {};
  vm.runInNewContext(source, { exports, process: { env: { APP_ENV: appEnv } } });
  return exports;
}

test('QA uses isolated Next distDir and cookie namespace', () => {
  const config = fs.readFileSync('next.config.mjs', 'utf8');
  assert.match(config, /\.next-qa/);
  assert.match(config, /\.next-full-qa/);
  assert.equal(loadRuntime('qa').runtimeCookieName('session'), 'session_qa');
  assert.equal(loadRuntime('qa').runtimeCookieName('oauth_flow'), 'oauth_flow_qa');
  assert.equal(loadRuntime('qa').runtimeCookieName('auth_reauth_grant'), 'auth_reauth_grant_qa');
});

test('Full Website QA uses a separate build and cookie namespace', () => {
  assert.equal(loadRuntime('full-qa').runtimeCookieName('session'), 'session_full_qa');
  assert.equal(loadRuntime('full-qa').runtimeCookieName('oauth_flow'), 'oauth_flow_full_qa');
  assert.equal(loadRuntime('full-qa').runtimeCookieName('auth_reauth_grant'), 'auth_reauth_grant_full_qa');
});

test('main website keeps historical cookie names', () => {
  const runtime = loadRuntime('');
  assert.equal(runtime.runtimeCookieName('session'), 'session');
  assert.equal(runtime.runtimeCookieName('oauth_flow'), 'oauth_flow');
  assert.equal(runtime.runtimeCookieName('auth_reauth_grant'), 'auth_reauth_grant');
});
