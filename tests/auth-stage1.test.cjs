// Stage 1 Authentication: chỉ dùng fixture/mocks, không đọc env thật hoặc DB thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function mockedRequire(id, mocks) {
  if (Object.hasOwn(mocks, id)) return mocks[id];
  if (id === '@/lib/runtime' || id === './runtime') return { isQaRuntime: false, runtimeCookieName: name => name };
  if (id === '@/lib/activity' || id === './activity') return { logActivity: async () => true };
  if (id === './session-registry' || id === '@/lib/session-registry') return { sessionRegistryEnabled: () => false, newSessionId: () => 'A'.repeat(43), createSessionRecord: async () => {}, validateSessionRecord: async () => true, revokeSession: async () => false, revokeAllSessionsOnConnection: async () => 0 };
  if (id === './auth-persistence' || id === '@/lib/auth-persistence') return { authPersistenceEnabled: () => false, reservePersistentRateLimit: async () => ({ ok: true }), isPersistentLoginBlocked: async () => false, recordPersistentLoginFailure: async () => ({ blocked: false }), clearPersistentLoginFailures: async () => {} };
  if (id === '@/lib/client-ip') return { resolveClientIp: () => 'unknown' };
  if (id === '@/lib/i18n-server') return { getLanguage: async () => 'vi' };
  if (id === './i18n' || id === '@/lib/i18n') return { getLanguage: async () => 'vi', tr: (_l, vi) => vi, t: (_l, key) => key };
  return require(id);
}
function load(file, mocks = {}, env = {}, globals = {}) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: id => mockedRequire(id, mocks),
    Buffer, URL, URLSearchParams, Response, Request, Headers, FormData, TextEncoder, Uint8Array,
    process: { env },
    fetch: globals.fetch ?? fetch,
    AbortSignal,
    console: { error() {} },
  }, { filename: file });
  return exports;
}

test('trusted proxy chỉ nhận X-Real-IP khi opt-in và từ chối header giả mạo', () => {
  const railway = load('src/lib/client-ip.ts', {}, { TRUSTED_PROXY: 'railway' });
  assert.equal(railway.resolveClientIp(new Headers({ 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '198.51.100.9' })), '203.0.113.10');
  assert.equal(railway.resolveClientIp(new Headers({ 'x-real-ip': 'not-an-ip', 'x-forwarded-for': '198.51.100.9' })), 'unknown');

  const local = load('src/lib/client-ip.ts', {}, { TRUSTED_PROXY: 'local' });
  assert.equal(local.resolveClientIp(new Headers({ 'x-forwarded-for': '2001:db8::1, 198.51.100.9' })), '2001:db8::1');
  const none = load('src/lib/client-ip.ts', {}, { TRUSTED_PROXY: 'none' });
  assert.equal(none.resolveClientIp(new Headers({ 'x-real-ip': '203.0.113.10' })), 'unknown');
});

test('đổi mật khẩu cấp session mới sau khi cập nhật hash', async () => {
  let sessions = 0;
  let savedHash = null;
  const actions = load('src/app/(light)/account/actions.ts', {
    'next/cache': { revalidatePath() {} },
    'next/navigation': { redirect: value => { throw Error(`REDIRECT:${value}`); } },
    '@/lib/auth': { requireUser: async () => ({ id: 'user-1' }), createSession: async (id, hash) => { assert.equal(id, 'user-1'); savedHash = hash; sessions++; } },
    '@/lib/auth-lock': { withAuthLock: async (_key, task) => task() },
    '@/lib/community': {}, '@/lib/discovery': {}, '@/lib/permissions': {}, '@/lib/uploads': { UploadError: class extends Error {} },
    '@/lib/profile': {}, '@/lib/discovery-community/model': { CommunityError: class extends Error {} }, '@/lib/tags': {},
    '@/lib/password': { verifyPassword: async (value, hash) => value === 'old-password' && hash === 'old-hash', hashPassword: async value => `new-hash:${value}` },
    '@/lib/users': { findUserById: async () => ({ passwordHash: 'old-hash' }), setPasswordHash: async (_id, hash) => { savedHash = hash; } },
    '@/lib/activity': { logActivity: async () => {} },
  });
  const form = new FormData();
  form.set('current', 'old-password'); form.set('password', 'new-password'); form.set('confirm', 'new-password');
  await assert.rejects(actions.changePasswordAction(form), /REDIRECT:\/account\/security\?ok=/);
  assert.equal(sessions, 1);
  assert.equal(savedHash, 'new-hash:new-password');
});

test('reset token không hợp lệ không chạy scrypt', async () => {
  let hashes = 0;
  const actions = load('src/app/(auth)/actions.ts', {
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': { redirect: value => { throw Error(`REDIRECT:${value}`); } },
    '@/lib/auth': {},
    '@/lib/auth-lock': { withAuthLock: async (_key, task) => task() },
    '@/lib/password-reset': { findValidResetToken: async () => null, consumeResetToken: async () => true, requestPasswordReset: async () => 'accepted' },
    '@/lib/password': { hashPassword: async () => { hashes++; return 'hash'; }, dummyVerify: async () => false, verifyPassword: async () => false },
    '@/lib/ratelimit': { reserveMemoryRateLimit: () => ({ ok: true }), isBlocked: async () => false, recordFailure: async () => {}, clearAttempts: async () => {} },
    '@/lib/client-ip': { resolveClientIp: () => 'unknown' },
    '@/lib/url': { safeNext: value => value || '/' },
    '@/lib/users': {},
  });
  const form = new FormData();
  form.set('token', 'a'.repeat(64)); form.set('password', 'new-password'); form.set('confirm', 'new-password');
  const result = await actions.resetPasswordAction({}, form);
  assert.match(result.error, /không hợp lệ/);
  assert.equal(hashes, 0);
});

test('SMTP failure vô hiệu hóa đúng token reset vừa tạo', async () => {
  let invalidated = null;
  const reset = load('src/lib/password-reset.ts', {
    './db': { pool: {
      query: async sql => sql.startsWith('SELECT COUNT') ? [[{ n: 0 }]] : [{}],
      execute: async (sql, params) => { assert.match(sql, /SET used_at/); invalidated = params[0]; return [{}]; },
    } },
    './oauth': { appUrl: () => 'https://fixture.invalid' },
    './mail': { isSmtpConfigured: () => true, sendMail: async () => false },
    './users': { findUserByEmail: async () => ({ id: 'user-1', email: 'member@example.invalid', isActive: true }) },
  }, { SESSION_SECRET: 'synthetic-session-secret-for-tests-only' });
  assert.equal(await reset.requestPasswordReset('member@example.invalid'), 'unavailable');
  assert.match(invalidated, /^[0-9a-f-]{36}$/);
});

test('SMTP QA sentinel vô hiệu hóa delivery thay vì rơi về cấu hình .env.local', () => {
  const mail = load('src/lib/mail.ts', {}, {
    SMTP_HOST: '__QA_SMTP_DISABLED__',
    SMTP_PORT: '0',
    SMTP_USER: '__QA_SMTP_DISABLED__',
    SMTP_PASSWORD: '__QA_SMTP_DISABLED__',
    EMAIL_FROM: '__QA_SMTP_DISABLED__',
    MAIL_FROM: '__QA_SMTP_DISABLED__',
  });
  assert.equal(mail.isSmtpConfigured(), false);
});

test('SMTP preflight dùng cùng transport và verify không gửi email', async () => {
  let transportOptions = null;
  let sendCalls = 0;
  const mail = load('src/lib/mail.ts', {
    nodemailer: {
      createTransport: options => {
        transportOptions = options;
        return {
          verify: async () => {},
          sendMail: async () => { sendCalls++; },
        };
      },
    },
  }, {
    SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_USER: 'qa@example.invalid', SMTP_PASSWORD: 'synthetic-app-password', EMAIL_FROM: 'qa@example.invalid',
  });
  const result = await mail.verifySmtpConnection();
  assert.equal(result.ok, true);
  assert.equal(result.code, 'OK');
  assert.equal(transportOptions.host, 'smtp.gmail.com');
  assert.equal(transportOptions.port, 587);
  assert.equal(transportOptions.secure, false);
  assert.equal(sendCalls, 0);
});

test('SMTP preflight chỉ trả mã lỗi an toàn khi AUTH thất bại', async () => {
  const mail = load('src/lib/mail.ts', {
    nodemailer: { createTransport: () => ({ verify: async () => { throw Object.assign(new Error('secret payload must not escape'), { code: 'EAUTH' }); } }) },
  }, {
    SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_USER: 'qa@example.invalid', SMTP_PASSWORD: 'synthetic-app-password', EMAIL_FROM: 'qa@example.invalid',
  });
  const result = await mail.verifySmtpConnection();
  assert.equal(result.ok, false);
  assert.equal(result.code, 'AUTHENTICATION');
  assert.doesNotMatch(JSON.stringify(result), /secret payload/i);
});

test('SMTP preflight phân biệt lỗi TLS khỏi lỗi network', async () => {
  const mail = load('src/lib/mail.ts', {
    nodemailer: { createTransport: () => ({ verify: async () => { throw Object.assign(new Error('certificate handshake failed'), { code: 'ESOCKET' }); } }) },
  }, {
    SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: 'qa@example.invalid', SMTP_PASSWORD: 'synthetic-app-password', EMAIL_FROM: 'qa@example.invalid',
  });
  const result = await mail.verifySmtpConnection();
  assert.equal(result.ok, false);
  assert.equal(result.code, 'TLS');
});

test('Resend gửi HTTPS qua adapter chung và không gọi SMTP', async () => {
  let request = null;
  let smtpCalls = 0;
  const mail = load('src/lib/mail.ts', {
    nodemailer: { createTransport: () => ({ sendMail: async () => { smtpCalls++; } }) },
  }, {
    EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'synthetic-resend-key', RESEND_FROM: 'TheLiems <noreply@example.invalid>',
  }, {
    fetch: async (url, init) => {
      request = { url, init };
      return { ok: true, status: 200 };
    },
  });
  const result = await mail.sendMailDetailed('member@example.invalid', 'OTP', 'Nội dung thử nghiệm');
  assert.equal(result.status, 'sent');
  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers['Content-Type'], 'application/json');
  assert.match(request.init.headers.Authorization, /^Bearer /);
  assert.equal(JSON.parse(request.init.body).from, 'TheLiems <noreply@example.invalid>');
  assert.equal(smtpCalls, 0);
});

test('Resend thiếu cấu hình hoặc trả lỗi auth thì fail closed', async () => {
  let calls = 0;
  const missing = load('src/lib/mail.ts', {}, { EMAIL_PROVIDER: 'resend', RESEND_FROM: 'noreply@example.invalid' }, { fetch: async () => { calls++; return { ok: true, status: 200 }; } });
  assert.equal(missing.isSmtpConfigured(), false);
  assert.equal((await missing.sendMailDetailed('a@example.invalid', 'x', 'y')).status, 'failed');
  assert.equal(calls, 0);

  const rejected = load('src/lib/mail.ts', {}, { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'synthetic-resend-key', RESEND_FROM: 'noreply@example.invalid' }, { fetch: async () => ({ ok: false, status: 401 }) });
  assert.equal((await rejected.sendMailDetailed('a@example.invalid', 'x', 'y')).status, 'failed');
});

test('Brevo gửi HTTPS qua adapter chung và không gọi SMTP/Resend', async () => {
  let request = null;
  const mail = load('src/lib/mail.ts', {
    nodemailer: { createTransport: () => { throw new Error('SMTP_SHOULD_NOT_BE_USED'); } },
  }, {
    EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'synthetic-brevo-key', BREVO_FROM_EMAIL: 'noreply@example.invalid', BREVO_FROM_NAME: 'TheLiems QA',
  }, {
    fetch: async (url, init) => { request = { url, init }; return { ok: true, status: 201 }; },
  });
  assert.equal(mail.isSmtpConfigured(), true);
  assert.equal((await mail.sendMailDetailed('member@example.invalid', 'OTP', 'Nội dung thử nghiệm', '<p>OTP</p>')).status, 'sent');
  assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers['Content-Type'], 'application/json');
  assert.match(request.init.headers['api-key'], /.+/);
  const body = JSON.parse(request.init.body);
  assert.deepEqual(body.sender, { email: 'noreply@example.invalid', name: 'TheLiems QA' });
  assert.deepEqual(body.to, [{ email: 'member@example.invalid' }]);
  assert.equal(body.textContent, 'Nội dung thử nghiệm');
  assert.equal(body.htmlContent, '<p>OTP</p>');
});

test('Brevo lỗi HTTP xác thực không làm rơi về SMTP', async () => {
  const mail = load('src/lib/mail.ts', {
    nodemailer: { createTransport: () => { throw new Error('SMTP_SHOULD_NOT_BE_USED'); } },
  }, {
    EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'synthetic-brevo-key', BREVO_FROM_EMAIL: 'noreply@example.invalid',
  }, { fetch: async () => ({ ok: false, status: 401 }) });
  assert.equal((await mail.sendMailDetailed('member@example.invalid', 'OTP', 'Nội dung thử nghiệm')).status, 'failed');
});

test('OTP đồng thời chỉ một lần xác minh thành công và email giữ branding TheLiems', () => {
  const otp = load('src/lib/register-otp.ts', {}, { SESSION_SECRET: 'synthetic-session-secret-for-tests-only' });
  const session = otp.createPendingOtpSession({ firstName: 'QA', lastName: '', email: 'qa@example.invalid', passwordHash: 'hash', ip: '203.0.113.10' });
  const outcomes = [otp.verifyAndConsumePendingOtp({ sessionId: session.sessionId, email: 'qa@example.invalid', otp: session.otp }), otp.verifyAndConsumePendingOtp({ sessionId: session.sessionId, email: 'qa@example.invalid', otp: session.otp })];
  assert.equal(outcomes.filter(result => result.ok).length, 1);
  assert.equal(outcomes.filter(result => !result.ok)[0].status, 410);
  const mail = otp.buildOtpEmailContent('123456', 'QA');
  assert.match(mail.subject, /TheLiems/);
  assert.doesNotMatch(`${mail.subject}\n${mail.text}\n${mail.html}`, /Rivanda/);
});

test('OTP verify có quota server-side theo session', () => {
  const otp = load('src/lib/register-otp.ts', {}, { SESSION_SECRET: 'synthetic-session-secret-for-tests-only' });
  const session = '11111111-1111-4111-8111-111111111111';
  for (let i = 0; i < 10; i++) assert.equal(otp.reserveVerifyRateLimit('203.0.113.10', session).ok, true);
  assert.equal(otp.reserveVerifyRateLimit('203.0.113.10', session).ok, false);
});

test('OAuth callback token chỉ được consume một lần trong một process', () => {
  const state = load('src/lib/oauth-state.ts', { './oauth': { isProvider: provider => provider === 'google' || provider === 'facebook' }, './url': { safeNext: value => value || '/' } }, { SESSION_SECRET: 'synthetic-session-secret-for-tests-only' });
  const token = ['header', 'payload', 'signature'].join('.');
  assert.equal(state.consumeOAuthFlowToken(token), true);
  assert.equal(state.consumeOAuthFlowToken(token), false);
});
