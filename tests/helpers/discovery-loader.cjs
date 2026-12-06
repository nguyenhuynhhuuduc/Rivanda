const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
function discoveryLoader(db, mocks = {}, globals = {}) {
  const cache = new Map();
  function load(file) {
    const absolute = path.resolve(root, file);
    if (cache.has(absolute)) return cache.get(absolute);
    const exports = {}; cache.set(absolute, exports);
    const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    function localRequire(id) {
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (id === '@/lib/i18n-server') return { getLanguage: async () => 'vi' };
      if (id === '@/lib/i18n-client') return { useLanguage: () => 'vi' };
      if (id === 'next/navigation') return {
        useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
        usePathname: () => '/',
      };
      if (id.endsWith('.module.css')) return { __esModule:true, default: new Proxy({}, {get:(_,key)=>String(key)}) };
      if (id === 'react') return { ...require('react'), cache: fn => fn };
      if (id.startsWith('@/') || id.startsWith('.')) {
        let resolved = id.startsWith('@/') ? path.resolve(root, 'src', id.slice(2)) : path.resolve(path.dirname(absolute), id);
        if (resolved === path.join(root, 'src/lib/db')) return { pool: db };
        if (/\.(json|cjs)$/.test(resolved) && fs.existsSync(resolved)) return require(resolved);
        if (!resolved.startsWith(path.join(root, 'src') + path.sep)) throw Error('TEST_IMPORT_OUTSIDE_SOURCE');
        resolved += fs.existsSync(resolved + '.ts') ? '.ts' : '.tsx';
        return load(resolved);
      }
      return require(id);
    }
    vm.runInNewContext(code, { exports, require: localRequire, Buffer, File, FormData, Uint8Array, URL, URLSearchParams, Response, Request,
      process: { cwd: () => root, env: {
        UPLOAD_DIR: process.env.DISCOVERY_QA_UPLOAD_DIR || path.join(process.env.DISCOVERY_QA_ROOT || require('node:os').tmpdir(), 'discovery-test-uploads'),
        SESSION_SECRET: 'synthetic-discovery-cursor-secret-for-tests-only',
        AUTH_PERSISTENCE: process.env.AUTH_PERSISTENCE || 'disabled',
        AUTH_SESSION_REGISTRY: process.env.AUTH_SESSION_REGISTRY || 'disabled',
        AUTH_OTP_HMAC_SECRET: process.env.AUTH_OTP_HMAC_SECRET || 'synthetic-otp-hmac-secret-for-qa-only-32chars',
        AUTH_OTP_KEY_VERSION: process.env.AUTH_OTP_KEY_VERSION || '1',
        AUTH_RATE_LIMIT_HMAC_SECRET: process.env.AUTH_RATE_LIMIT_HMAC_SECRET || 'synthetic-rate-hmac-secret-for-qa-only-32chars',
        AUTH_RATE_LIMIT_HMAC_KEY_VERSION: process.env.AUTH_RATE_LIMIT_HMAC_KEY_VERSION || '1',
      } }, console: { error() {} }, ...globals }, { filename: file });
    return exports;
  }
  return load;
}
module.exports = { discoveryLoader, root };
