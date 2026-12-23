const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  const origResolve = Module._resolveFilename;
  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) return mocks[spec];
    if (spec.startsWith('@/')) {
      const target = path.join(ROOT, 'src', spec.slice(2));
      const candidates = [target, `${target}.ts`, `${target}.tsx`, path.join(target, 'index.ts')];
      for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          const rel = path.relative(ROOT, c).replace(/\\/g, '/');
          if (Object.prototype.hasOwnProperty.call(mocks, rel)) return mocks[rel];
          if (c.endsWith('.ts') || c.endsWith('.tsx')) return loadTs(rel, mocks);
          return require(c);
        }
      }
    }
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const target = path.resolve(path.dirname(fullPath), spec);
      const candidates = [target, `${target}.ts`, `${target}.tsx`, path.join(target, 'index.ts')];
      for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          const rel = path.relative(ROOT, c).replace(/\\/g, '/');
          if (Object.prototype.hasOwnProperty.call(mocks, rel)) return mocks[rel];
          if (c.endsWith('.ts') || c.endsWith('.tsx')) return loadTs(rel, mocks);
          return require(c);
        }
      }
    }
    return require(spec);
  };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', transpiled);
  fn(customRequire, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

test('P1-1: AI persistent quota enforces personal/system success limits and attempt limits without double-counting stats', async () => {
  const buckets = new Map();
  const makeConn = () => ({
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (sql, params) => {
      if (/INSERT IGNORE INTO ai_usage_buckets/i.test(sql)) {
        const [day, key, kind] = params;
        const id = `${day}|${key}`;
        if (!buckets.has(id)) buckets.set(id, { day, key, kind, request_count: 0, success_count: 0 });
        return [{ affectedRows: 1 }];
      }
      if (/SET request_count = request_count \+ 1/i.test(sql)) {
        const day = params[0];
        const key = params[1] || '__system__';
        const row = buckets.get(`${day}|${key}`);
        if (row) row.request_count += 1;
        return [{ affectedRows: 1 }];
      }
      if (/SET success_count=IF/i.test(sql)) {
        const [limit, day, keyParam] = params;
        const key = keyParam || '__system__';
        const row = buckets.get(`${day}|${key}`);
        if (row && row.success_count < limit) row.success_count += 1;
        return [{ affectedRows: 1 }];
      }
      return [{ affectedRows: 0 }];
    },
    query: async (sql, params) => {
      if (/SELECT request_count, success_count FROM ai_usage_buckets/i.test(sql)) {
        const [day, key] = params;
        const row = buckets.get(`${day}|${key}`);
        return [row ? [row] : []];
      }
      if (/SELECT success_count FROM ai_usage_buckets/i.test(sql)) {
        const [day, key] = params;
        const row = buckets.get(`${day}|${key}`);
        return [row ? [{ success_count: row.success_count }] : []];
      }
      return [[]];
    },
  });

  const pool = {
    getConnection: async () => makeConn(),
    query: async (sql) => {
      if (/information_schema\.COLUMNS/i.test(sql)) return [[{ 1: 1 }]];
      if (/FROM ai_usage_buckets WHERE bucket_date=UTC_DATE/i.test(sql)) {
        const all = [...buckets.values()];
        const sys = all.filter((r) => r.kind === 'system');
        const src = sys.length > 0 ? sys : all.filter((r) => r.kind !== 'system');
        return [[{
          attempts: src.reduce((a, r) => a + r.request_count, 0),
          successes: src.reduce((a, r) => a + r.success_count, 0),
        }]];
      }
      return [[]];
    },
  };

  const rl = loadTs('src/lib/ai/rate-limit.ts', { '@/lib/db': { pool } });
  const cfg = loadTs('src/lib/ai/config.ts', { '@/lib/db': { pool } });
  const limits = { guest: 2, member: 10, admin: null, system: 3 };

  // User A uses 2 successful requests -> 3rd must be blocked as personal quota exceeded
  assert.equal((await rl.reserveAiRequest('guest:1.1.1.1', 'guest', limits)).ok, true);
  assert.equal(await rl.recordAiSuccess('guest:1.1.1.1', 'guest', limits), 1);
  assert.equal((await rl.reserveAiRequest('guest:1.1.1.1', 'guest', limits)).ok, true);
  assert.equal(await rl.recordAiSuccess('guest:1.1.1.1', 'guest', limits), 0);
  const thirdA = await rl.reserveAiRequest('guest:1.1.1.1', 'guest', limits);
  assert.deepEqual(thirdA, { ok: false, remaining: 0, reason: 'personal' });

  // User B uses 1 successful request -> hits system limit (3) -> User C must be blocked as system quota exceeded
  assert.equal((await rl.reserveAiRequest('guest:2.2.2.2', 'guest', limits)).ok, true);
  assert.equal(await rl.recordAiSuccess('guest:2.2.2.2', 'guest', limits), 1);
  const firstC = await rl.reserveAiRequest('guest:3.3.3.3', 'guest', limits);
  assert.deepEqual(firstC, { ok: false, remaining: 0, reason: 'system' });

  // aiUsageStats must report exact 3 attempts / 3 successes (NOT double-counted 6!)
  const stats = await cfg.aiUsageStats();
  assert.deepEqual(stats, { available: true, attempts: 3, successes: 3 });

  // Also verify failed attempt ceiling (ATTEMPT_MULTIPLIER = 2) blocks after 2 * limit attempts even with 0 successes
  buckets.clear();
  const attemptLimits = { guest: 1, member: 5, admin: null, system: 10 };
  assert.equal((await rl.reserveAiRequest('guest:4.4.4.4', 'guest', attemptLimits)).ok, true);
  assert.equal((await rl.reserveAiRequest('guest:4.4.4.4', 'guest', attemptLimits)).ok, true);
  const thirdFail = await rl.reserveAiRequest('guest:4.4.4.4', 'guest', attemptLimits);
  assert.deepEqual(thirdFail, { ok: false, remaining: 0, reason: 'personal' });
});

test('P1-2: Message request block writes community_blocks, cannot be reset to pending, and followers privacy works', async () => {
  const storeSrc = fs.readFileSync(path.join(ROOT, 'src/lib/chat/store.ts'), 'utf8');
  assert.doesNotMatch(storeSrc, /status IN \('declined','blocked'\)/);
  assert.match(storeSrc, /INSERT IGNORE INTO community_blocks \(blocker_id, blocked_id\)/);
  assert.match(storeSrc, /status='blocked'/);

  const queries = [];
  const conn = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/SELECT \* FROM message_requests WHERE id=\? AND recipient_id=\? AND status='pending'/i.test(sql)) {
        return [[{ id: params[0], sender_id: '11111111-1111-4111-8111-111111111111', recipient_id: params[1], status: 'pending' }]];
      }
      return [[]];
    },
  };
  let blockedRowPresent = false;
  const pool = {
    getConnection: async () => conn,
    query: async (sql) => {
      if (/FROM message_requests WHERE .*status='blocked'/i.test(sql)) {
        return [blockedRowPresent ? [{ status: 'blocked' }] : []];
      }
      return [[]];
    },
  };
  const chatStore = loadTs('src/lib/chat/store.ts', {
    '@/lib/db': { pool },
    '@/lib/users': { displayName: () => 'Test' },
    '@/lib/discovery-community/presence': { getPresenceStatus: () => ({ online: false, lastSeenAt: null }) },
    '@/lib/community-privacy': {
      assertInteractionAllowed: async () => {},
      canMessage: async () => false,
      communityPrivacySchemaReady: async () => true,
      getCommunityPrivacy: async () => ({ allowMessages: 'mutual' }),
      reserveChatRate: async () => true,
    },
  });

  await chatStore.respondMessageRequest(
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    'block',
  );
  assert.ok(queries.some((q) => /UPDATE message_requests SET status=\?/i.test(q.sql) && q.params[0] === 'blocked'));
  assert.ok(queries.some((q) => /INSERT IGNORE INTO community_blocks/i.test(q.sql)));
  assert.ok(queries.some((q) => /DELETE FROM follows/i.test(q.sql)));

  blockedRowPresent = true;
  await assert.rejects(
    () => chatStore.sendMessageRequest('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'),
    (err) => err && err.status === 403,
  );
});

test('P1-3: Profile visibility matrix, Account privacy nav link, and Discovery interactions block check', async () => {
  const OWNER = '11111111-1111-4111-8111-111111111111';
  const OTHER = '22222222-2222-4222-8222-222222222222';
  const ADMIN = '33333333-3333-4333-8333-333333333333';
  let visibility = 'public';
  let blocked = false;
  const pool = {
    query: async (sql) => {
      if (/FROM community_blocks/i.test(sql)) return [blocked ? [{ 1: 1 }] : []];
      if (/FROM community_privacy_settings/i.test(sql)) {
        return [[{ profile_visibility: visibility, allow_follow: 1, allow_messages: 'mutual', show_online: 1, stranger_chat_opt_in: 0, age_verified_at: null, stranger_terms_version: null }]];
      }
      return [[]];
    },
  };
  const privacy = loadTs('src/lib/community-privacy.ts', { '@/lib/db': { pool } });

  visibility = 'public'; blocked = false;
  assert.equal(await privacy.canViewProfile(OWNER, null), true);
  assert.equal(await privacy.canViewProfile(OWNER, { id: OTHER, role: 'member' }), true);

  visibility = 'members'; blocked = false;
  assert.equal(await privacy.canViewProfile(OWNER, null), false);
  assert.equal(await privacy.canViewProfile(OWNER, { id: OTHER, role: 'member' }), true);
  assert.equal(await privacy.canViewProfile(OWNER, { id: OWNER, role: 'member' }), true);

  visibility = 'private'; blocked = false;
  assert.equal(await privacy.canViewProfile(OWNER, null), false);
  assert.equal(await privacy.canViewProfile(OWNER, { id: OTHER, role: 'member' }), false);
  assert.equal(await privacy.canViewProfile(OWNER, { id: OWNER, role: 'member' }), true);
  assert.equal(await privacy.canViewProfile(OWNER, { id: ADMIN, role: 'admin' }), true);

  visibility = 'public'; blocked = true;
  assert.equal(await privacy.canViewProfile(OWNER, { id: OTHER, role: 'member' }), false);
  assert.equal(await privacy.canViewProfile(OWNER, { id: ADMIN, role: 'admin' }), true);

  const accountLayout = fs.readFileSync(path.join(ROOT, 'src/app/(light)/account/layout.tsx'), 'utf8');
  const profileLayout = fs.readFileSync(path.join(ROOT, 'src/app/(light)/profile/[id]/layout.tsx'), 'utf8');
  const profilePage = fs.readFileSync(path.join(ROOT, 'src/app/(light)/profile/[id]/page.tsx'), 'utf8');
  const interactions = fs.readFileSync(path.join(ROOT, 'src/lib/discovery-community/interactions.ts'), 'utf8');
  assert.match(accountLayout, /\/account\/privacy/);
  assert.match(profileLayout, /canViewProfile/);
  assert.match(profilePage, /canViewProfile/);
  assert.match(interactions, /community_blocks/);
});

test('P1-4: OAuth start/callback use runtime SESSION_COOKIE and Security page emits matching CSRF tokens', () => {
  const startSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/auth/[provider]/start/route.ts'), 'utf8');
  const cbSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/auth/[provider]/callback/route.ts'), 'utf8');
  const secSrc = fs.readFileSync(path.join(ROOT, 'src/app/(light)/account/security/page.tsx'), 'utf8');

  assert.match(startSrc, /jar\.get\(SESSION_COOKIE\)/);
  assert.doesNotMatch(startSrc, /jar\.get\("session"\)/);
  assert.match(cbSrc, /jar\.get\(SESSION_COOKIE\)/);
  assert.doesNotMatch(cbSrc, /jar\.get\("session"\)/);
  assert.match(secSrc, /oauthStartCsrfToken\(currentSession,\s*"google",\s*"link"\)/);
  assert.match(secSrc, /oauthStartCsrfToken\(currentSession,\s*"google",\s*"oauth_unlink"\)/);
  assert.match(secSrc, /action=\{`\/api\/auth\/\$\{provider\}\/start\?reauth=1`\}>\s*<input type="hidden" name="csrf"/);
});

test('P1-5: Admin Stranger Chat allows moderator report handling, restricts rules to admin, and rolls back on 409', async () => {
  let currentUser = { id: '11111111-1111-4111-8111-111111111111', role: 'moderator' };
  let rolledBack = 0;
  let released = 0;
  const conn = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => { rolledBack += 1; },
    release: () => { released += 1; },
    query: async (sql) => {
      if (/FROM stranger_chat_reports WHERE id=\? FOR UPDATE/i.test(sql)) {
        return [[{ reporter_user_id: '22222222-2222-4222-8222-222222222222', session_id: '33333333-3333-4333-8333-333333333333', status: 'reviewed' }]];
      }
      return [[]];
    },
  };
  const pool = {
    getConnection: async () => conn,
    query: async () => [[]],
  };

  const route = loadTs('src/app/api/admin/stranger-chat/route.ts', {
    '@/lib/auth': { getCurrentUser: async () => currentUser },
    '@/lib/db': { pool },
    '@/lib/activity': { logActivity: async () => {} },
  });

  // Moderator can review reports, and 409 MUST rollback and release connection
  const res409 = await route.POST(new Request('http://localhost:3000/api/admin/stranger-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reportId: '44444444-4444-4444-8444-444444444444', decision: 'dismiss' }),
  }));
  assert.equal(res409.status, 409);
  assert.ok(rolledBack >= 1, 'Expected conn.rollback() on 409');
  assert.equal(released, 1, 'Expected conn.release() on 409');

  // Moderator cannot mutate global moderation rules (settings.manage is admin-only)
  const resRuleMod = await route.POST(new Request('http://localhost:3000/api/admin/stranger-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'rule_upsert', phrase: 'badword', ruleAction: 'block' }),
  }));
  assert.equal(resRuleMod.status, 403);

  // Regular member is rejected on GET
  currentUser = { id: '55555555-5555-4555-8555-555555555555', role: 'member' };
  const resMember = await route.GET();
  assert.equal(resMember.status, 403);
});
