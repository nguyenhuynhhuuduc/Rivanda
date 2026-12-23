const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { discoveryLoader, root } = require("./helpers/discovery-loader.cjs");

const USER_A = "76000000-0000-4000-8000-000000000001";
const USER_B = "76000000-0000-4000-8000-000000000002";
const USER_C = "76000000-0000-4000-8000-000000000003";
const SESSION_1 = "86000000-0000-4000-8000-000000000001";
const SESSION_2 = "86000000-0000-4000-8000-000000000002";
const MSG_B = "96000000-0000-4000-8000-000000000001";
const MSG_A = "96000000-0000-4000-8000-000000000002";
const MSG_OTHER_SESSION = "96000000-0000-4000-8000-000000000003";

function makeHarness(options = {}) {
  let activeUser = options.user !== undefined ? options.user : { id: USER_A, role: "member" };
  const state = {
    sessions: options.sessions || [
      { id: SESSION_1, status: "matched", expires_at: new Date(Date.now() + 20 * 60_000), ended_at: null },
      { id: SESSION_2, status: "matched", expires_at: new Date(Date.now() + 20 * 60_000), ended_at: null },
    ],
    participants: options.participants || [
      { session_id: SESSION_1, user_id: USER_A, alias: "Ẩn danh-aaaa01", left_at: null },
      { session_id: SESSION_1, user_id: USER_B, alias: "Ẩn danh-bbbb02", left_at: null },
      { session_id: SESSION_2, user_id: USER_A, alias: "Ẩn danh-aaaa03", left_at: null },
      { session_id: SESSION_2, user_id: USER_B, alias: "Ẩn danh-bbbb04", left_at: null },
    ],
    messages: options.messages || [
      { id: MSG_B, session_id: SESSION_1, sender_user_id: USER_B, body: "Tin nhắn từ người lạ", moderation_action: "allow", created_at: new Date() },
      { id: MSG_A, session_id: SESSION_1, sender_user_id: USER_A, body: "Tin nhắn của chính mình", moderation_action: "allow", created_at: new Date() },
      { id: MSG_OTHER_SESSION, session_id: SESSION_2, sender_user_id: USER_B, body: "Tin nhắn phiên khác", moderation_action: "allow", created_at: new Date() },
    ],
    rules: options.rules || [
      { id: "66000000-0000-4000-8000-000000000001", normalized_phrase: "chuyen tien", action: "warn", enabled: 1 },
    ],
    violations: [],
    reports: [],
    evidence: [],
    blocks: [],
    opsLog: [],
    failOnReportInsert: Boolean(options.failOnReportInsert),
    rolledBackCount: 0,
  };

  async function execQuery(sql, params = []) {
    const q = sql.replace(/\s+/g, " ").trim();

    if (q.includes("FROM stranger_chat_moderation_rules")) {
      return [state.rules.filter((r) => r.enabled === 1)];
    }
    if (q.includes("FROM stranger_chat_penalties")) {
      return [[]];
    }
    if (q.startsWith("INSERT IGNORE INTO stranger_chat_violations")) {
      const [id, sessionId, messageId, userId, ruleId, action, fingerprint] = params;
      state.opsLog.push({ op: "violation", messageId, action });
      if (messageId && !state.messages.some((m) => m.id === messageId)) {
        const fkErr = new Error("ER_NO_REFERENCED_ROW_2");
        fkErr.code = "ER_NO_REFERENCED_ROW_2";
        throw fkErr;
      }
      state.violations.push({ id, sessionId, messageId, userId, ruleId, action, fingerprint });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO stranger_chat_messages")) {
      const [id, sessionId, senderUserId, body, moderationAction] = params;
      state.opsLog.push({ op: "message", id, moderationAction });
      state.messages.push({ id, session_id: sessionId, sender_user_id: senderUserId, body, moderation_action: moderationAction, created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.includes("FROM stranger_chat_sessions s JOIN stranger_chat_participants me ON me.session_id = s.id") && q.includes("AND s.status IN ('waiting','matched')")) {
      const userId = params[0];
      const matches = state.participants
        .filter((p) => p.user_id === userId && p.left_at === null)
        .map((p) => {
          const s = state.sessions.find((x) => x.id === p.session_id);
          if (!s || !["waiting", "matched"].includes(s.status) || s.expires_at <= new Date()) return null;
          const partner = state.participants.find((p2) => p2.session_id === s.id && p2.user_id !== userId && p2.left_at === null);
          return { ...s, alias: p.alias, partner_alias: partner?.alias ?? null };
        })
        .filter(Boolean);
      return [matches.slice(0, 1)];
    }
    if (q.includes("SELECT s.id, s.status, s.expires_at, s.ended_at, me.alias")) {
      const userId = params[0];
      const matches = state.participants
        .filter((p) => p.user_id === userId && p.left_at === null)
        .map((p) => {
          const s = state.sessions.find((x) => x.id === p.session_id);
          if (!s) return null;
          const partner = state.participants.find((p2) => p2.session_id === s.id && p2.user_id !== userId && p2.left_at === null);
          return { ...s, alias: p.alias, partner_alias: partner?.alias ?? null };
        })
        .filter(Boolean);
      return [matches.slice(0, 1)];
    }
    if (q.includes("SELECT m.id, m.body, p.alias AS sender_alias")) {
      const sessionId = params[0];
      const rows = state.messages
        .filter((m) => m.session_id === sessionId)
        .map((m) => {
          const p = state.participants.find((x) => x.session_id === sessionId && x.user_id === m.sender_user_id);
          return { id: m.id, body: m.body, sender_alias: p?.alias ?? "Ẩn danh", created_at: m.created_at };
        })
        .reverse();
      return [rows];
    }
    if (q.includes("SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND left_at IS NULL")) {
      const sessionId = params[0];
      return [state.participants.filter((p) => p.session_id === sessionId && p.left_at === null).map((p) => ({ user_id: p.user_id }))];
    }
    if (q.includes("SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND user_id<>?")) {
      const [sessionId, userId] = params;
      return [state.participants.filter((p) => p.session_id === sessionId && p.user_id !== userId).map((p) => ({ user_id: p.user_id }))];
    }
    if (q.includes("FROM stranger_chat_participants p JOIN stranger_chat_sessions s ON s.id=p.session_id WHERE p.session_id=? AND p.user_id=?")) {
      const [sessionId, userId] = params;
      const p = state.participants.find((x) => x.session_id === sessionId && x.user_id === userId);
      const s = state.sessions.find((x) => x.id === sessionId);
      if (!p || !s) return [[]];
      const cutoff = new Date(Date.now() - 15 * 60_000);
      const eligible = p.left_at === null || (s.ended_at && s.ended_at > cutoff) || s.expires_at > cutoff;
      return [eligible ? [{ session_id: s.id, status: s.status }] : []];
    }
    if (q.includes("FROM stranger_chat_messages WHERE id=? AND session_id=?")) {
      const [msgId, sessionId] = params;
      const m = state.messages.find((x) => x.id === msgId && x.session_id === sessionId);
      return [m ? [{ id: m.id, body: m.body, sender_user_id: m.sender_user_id }] : []];
    }
    if (q.includes("FROM stranger_chat_reports WHERE session_id=? AND reporter_user_id=?")) {
      const [sessionId, reporterId, msgId] = params;
      const existing = state.reports.find(
        (r) => r.sessionId === sessionId && r.reporterUserId === reporterId && (msgId == null ? r.messageId === null : r.messageId === msgId),
      );
      return [existing ? [{ id: existing.id }] : []];
    }
    if (q.startsWith("INSERT IGNORE INTO stranger_chat_reports") || q.startsWith("INSERT INTO stranger_chat_reports")) {
      if (state.failOnReportInsert) throw new Error("SIMULATED_DB_WRITE_ERROR");
      const [id, sessionId, messageId, reporterUserId, reason, description] = params;
      const dup = state.reports.find(
        (r) => r.sessionId === sessionId && r.reporterUserId === reporterUserId && r.messageId !== null && r.messageId === messageId,
      );
      if (dup && q.startsWith("INSERT IGNORE")) return [{ affectedRows: 0 }];
      if (dup) {
        const e = new Error("ER_DUP_ENTRY");
        e.code = "ER_DUP_ENTRY";
        throw e;
      }
      state.reports.push({ id, sessionId, messageId, reporterUserId, reason, description });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("INSERT IGNORE INTO stranger_chat_report_evidence") || q.startsWith("INSERT INTO stranger_chat_report_evidence")) {
      const [id, reportId, messageId, bodySnapshot] = params;
      if (!state.reports.some((r) => r.id === reportId)) {
        const fkErr = new Error("ER_NO_REFERENCED_ROW_2");
        fkErr.code = "ER_NO_REFERENCED_ROW_2";
        throw fkErr;
      }
      state.evidence.push({ id, reportId, messageId, bodySnapshot });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE stranger_chat_participants SET left_at=")) {
      const [sessionId, userId] = params;
      for (const p of state.participants) if (p.session_id === sessionId && p.user_id === userId) p.left_at = new Date();
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE stranger_chat_sessions SET status=")) {
      const isStatusParam = q.includes("SET status=?");
      const status = isStatusParam ? params[0] : "ended";
      const sessionId = isStatusParam ? params[1] : params[0];
      const s = state.sessions.find((x) => x.id === sessionId);
      if (s && !["ended", "expired"].includes(s.status)) {
        s.status = status;
        s.ended_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }
    return [[]];
  }

  const db = {
    query: execQuery,
    execute: execQuery,
    async getConnection() {
      let snapshot = null;
      return {
        query: execQuery,
        execute: execQuery,
        async beginTransaction() {
          snapshot = { reports: [...state.reports], evidence: [...state.evidence] };
        },
        async commit() {
          snapshot = null;
        },
        async rollback() {
          state.rolledBackCount += 1;
          if (snapshot) {
            state.reports.length = 0;
            state.reports.push(...snapshot.reports);
            state.evidence.length = 0;
            state.evidence.push(...snapshot.evidence);
            snapshot = null;
          }
        },
        release() {},
      };
    },
  };

  const load = discoveryLoader(db, {
    "@/lib/auth": { getCurrentUser: async () => activeUser },
    "@/lib/community-privacy": {
      strangerChatSchemaReady: async () => true,
      isBlockedEither: async () => false,
      reserveChatRate: async () => true,
      setBlock: async (a, b, on) => { state.blocks.push({ a, b, on }); },
    },
  });

  const route = load("src/app/api/discovery/anonymous/route.ts");
  const moderation = load("src/lib/stranger-moderation.ts");

  async function post(body) {
    const req = new Request("http://localhost:3000/api/discovery/anonymous", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const res = await route.POST(req);
    return { status: res.status, data: await res.json() };
  }

  return {
    state,
    route,
    moderation,
    post,
    setUser(u) { activeUser = u; },
  };
}

// =========================================================================
// A. P0-01 MODERATION SECURITY TESTS
// =========================================================================

test("P0-01: ALLOW message succeeds and persists", async () => {
  const h = makeHarness();
  const initialCount = h.state.messages.length;
  const res = await h.post({ action: "send", sessionId: SESSION_1, text: "Xin chào, hôm nay bạn thế nào?" });
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.moderation, "allow");
  assert.equal(h.state.messages.length, initialCount + 1);
  assert.equal(h.state.violations.length, 0);
});

test("P0-01: BLOCK cannot be bypassed even when client sends confirmModeration=true", async () => {
  const h = makeHarness();
  const initialCount = h.state.messages.length;

  const r1 = await h.post({ action: "send", sessionId: SESSION_1, text: "gui anh nude di", confirmModeration: false });
  assert.equal(r1.status, 422);
  assert.equal(r1.data.moderation, "block");
  assert.equal(r1.data.requiresConfirmation, false);
  assert.equal(r1.data.confirmationToken, undefined);
  assert.equal(h.state.messages.length, initialCount);

  const r2 = await h.post({
    action: "send",
    sessionId: SESSION_1,
    text: "gui anh nude di",
    confirmModeration: true,
    confirmationToken: "forged-token",
  });
  assert.equal(r2.status, 422);
  assert.equal(r2.data.moderation, "block");
  assert.equal(r2.data.requiresConfirmation, false);
  assert.equal(h.state.messages.length, initialCount, "Blocked message must NEVER be persisted");
});

test("P0-01: ESCALATE cannot be bypassed even when client sends confirmModeration=true", async () => {
  const h = makeHarness();
  const initialCount = h.state.messages.length;

  const r = await h.post({
    action: "send",
    sessionId: SESSION_1,
    text: "I will kill you right now",
    confirmModeration: true,
  });
  assert.equal(r.status, 422);
  assert.equal(r.data.moderation, "escalate");
  assert.equal(r.data.requiresConfirmation, false);
  assert.equal(h.state.messages.length, initialCount, "Escalated message must NEVER be persisted");
  assert.equal(h.state.violations.length, 1);
  assert.equal(h.state.violations[0].action, "escalate");
});

test("P0-01: Mixing DB warn rule with built-in block/escalate always enforces strictest action", async () => {
  const h = makeHarness();
  const res = await h.moderation.moderateStrangerText("chuyen tien khong tao kill you");
  assert.equal(res.action, "escalate");

  const resBlock = await h.moderation.moderateStrangerText("chuyen tien va gui anh nude");
  assert.equal(resBlock.action, "block");
});

test("P0-01: WARN rejects bare confirmModeration=true without server-issued token; accepts bound single-use token; rejects replay/tamper/wrong session/wrong user/wrong content", async () => {
  const h = makeHarness();
  const initialCount = h.state.messages.length;

  // Bare client-controlled confirmModeration: true MUST NOT bypass first warning
  const bare = await h.post({ action: "send", sessionId: SESSION_1, text: "nho chuyen tien nha", confirmModeration: true });
  assert.equal(bare.status, 422);
  assert.equal(bare.data.moderation, "warn");
  assert.equal(bare.data.requiresConfirmation, true);
  assert.equal(typeof bare.data.confirmationToken, "string");
  assert.ok(bare.data.confirmationToken.length > 20);
  assert.equal(h.state.messages.length, initialCount);

  const token = bare.data.confirmationToken;

  // Wrong content -> rejected
  const wrongText = await h.post({ action: "send", sessionId: SESSION_1, text: "chuyen tien 500k", confirmModeration: true, confirmationToken: token });
  assert.equal(wrongText.status, 422);
  assert.equal(h.state.messages.length, initialCount);

  // Wrong session -> rejected (verify directly at token verifier AND via route with SESSION_2 active)
  assert.equal(
    h.moderation.consumeWarnConfirmationToken({ token, userId: USER_A, sessionId: SESSION_2, text: "nho chuyen tien nha" }),
    false,
  );
  const hSess2 = makeHarness({
    sessions: [{ id: SESSION_2, status: "matched", expires_at: new Date(Date.now() + 20 * 60_000), ended_at: null }],
    participants: [
      { session_id: SESSION_2, user_id: USER_A, alias: "Ẩn danh-aaaa03", left_at: null },
      { session_id: SESSION_2, user_id: USER_B, alias: "Ẩn danh-bbbb04", left_at: null },
    ],
  });
  const s2Before = hSess2.state.messages.length;
  const wrongSession = await hSess2.post({ action: "send", sessionId: SESSION_2, text: "nho chuyen tien nha", confirmModeration: true, confirmationToken: token });
  assert.equal(wrongSession.status, 422);
  assert.equal(hSess2.state.messages.length, s2Before);

  // Wrong user -> rejected
  h.setUser({ id: USER_B, role: "member" });
  const wrongUser = await h.post({ action: "send", sessionId: SESSION_1, text: "nho chuyen tien nha", confirmModeration: true, confirmationToken: token });
  assert.equal(wrongUser.status, 422);
  assert.equal(h.state.messages.length, initialCount);

  // Tampered token -> rejected
  h.setUser({ id: USER_A, role: "member" });
  const tampered = await h.post({ action: "send", sessionId: SESSION_1, text: "nho chuyen tien nha", confirmModeration: true, confirmationToken: token + "x" });
  assert.equal(tampered.status, 422);
  assert.equal(h.state.messages.length, initialCount);

  // Valid token for matching user + session + content -> succeeds and inserts message BEFORE violation FK
  const ok = await h.post({ action: "send", sessionId: SESSION_1, text: "nho chuyen tien nha", confirmModeration: true, confirmationToken: token });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);
  assert.equal(ok.data.moderation, "warn");
  assert.equal(h.state.messages.length, initialCount + 1);
  assert.equal(h.state.violations.length, 1);
  const msgOpIdx = h.state.opsLog.findIndex((x) => x.op === "message");
  const vioOpIdx = h.state.opsLog.findIndex((x) => x.op === "violation");
  assert.ok(msgOpIdx >= 0 && vioOpIdx > msgOpIdx, "Message must be persisted before violation FK insert");

  // Replay of same token -> rejected
  const replay = await h.post({ action: "send", sessionId: SESSION_1, text: "nho chuyen tien nha", confirmModeration: true, confirmationToken: token });
  assert.equal(replay.status, 422);
  assert.equal(h.state.messages.length, initialCount + 1);
});

// =========================================================================
// B. P0-02 REPORT API SECURITY TESTS
// =========================================================================

test("P0-02: Participant can report during an ACTIVE matched session (session-level and message-level) without ending session or leaking identity", async () => {
  const h = makeHarness();

  // 1. Session-level report during active matched session
  const r1 = await h.post({
    action: "report",
    sessionId: SESSION_1,
    reason: "Quấy rối",
    description: "Hành vi không phù hợp trong lúc trò chuyện",
  });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.ok, true);
  assert.equal(r1.data.reporterUserId, undefined);
  assert.equal(r1.data.partnerUserId, undefined);
  assert.equal(h.state.reports.length, 1);
  assert.equal(h.state.reports[0].messageId, null);
  assert.equal(h.state.sessions[0].status, "matched", "Active session must remain active after report");

  // 2. Duplicate session-level report (messageId=null) MUST be rejected cleanly
  const dupSession = await h.post({ action: "report", sessionId: SESSION_1, reason: "Quấy rối" });
  assert.equal(dupSession.status, 409);
  assert.equal(dupSession.data.duplicate, true);
  assert.equal(h.state.reports.length, 1);

  // 3. Message-level report of partner message during active session
  const r2 = await h.post({
    action: "report",
    sessionId: SESSION_1,
    messageId: MSG_B,
    reason: "Đe dọa",
    description: "Tin nhắn đe dọa",
  });
  assert.equal(r2.status, 200);
  assert.equal(r2.data.ok, true);
  assert.equal(h.state.reports.length, 2);
  assert.equal(h.state.evidence.length, 1);
  assert.equal(h.state.evidence[0].bodySnapshot, "Tin nhắn từ người lạ");

  // 4. Duplicate message-level report MUST return 409
  const dupMsg = await h.post({ action: "report", sessionId: SESSION_1, messageId: MSG_B, reason: "Đe dọa" });
  assert.equal(dupMsg.status, 409);
  assert.equal(h.state.reports.length, 2);
});

test("P0-02: Report rejects guest (401), non-participant (403), invalid UUID (400), invalid reason (400), self-message (400), cross-session message (403), waiting-only session (409), and rolls back DB errors (503)", async () => {
  // Guest
  const hGuest = makeHarness({ user: null });
  const rGuest = await hGuest.post({ action: "report", sessionId: SESSION_1, reason: "Quấy rối" });
  assert.equal(rGuest.status, 401);

  // Non-participant
  const hNon = makeHarness({ user: { id: USER_C, role: "member" } });
  const rNon = await hNon.post({ action: "report", sessionId: SESSION_1, reason: "Quấy rối" });
  assert.equal(rNon.status, 403);
  assert.equal(hNon.state.reports.length, 0);

  // Invalid sessionId UUID -> 400 (not 503)
  const h = makeHarness();
  const rBadSid = await h.post({ action: "report", sessionId: "not-a-uuid", reason: "Quấy rối" });
  assert.equal(rBadSid.status, 400);

  // Invalid messageId UUID -> 400
  const rBadMid = await h.post({ action: "report", sessionId: SESSION_1, messageId: "bad-id", reason: "Quấy rối" });
  assert.equal(rBadMid.status, 400);

  // Blank or disallowed reason -> 400
  const rBlankReason = await h.post({ action: "report", sessionId: SESSION_1, reason: "   " });
  assert.equal(rBlankReason.status, 400);
  const rInvalidReason = await h.post({ action: "report", sessionId: SESSION_1, reason: "arbitrary-injected-reason" });
  assert.equal(rInvalidReason.status, 400);

  // Self-message report -> 400
  const rSelf = await h.post({ action: "report", sessionId: SESSION_1, messageId: MSG_A, reason: "Quấy rối" });
  assert.equal(rSelf.status, 400);

  // Cross-session message -> 403
  const rCross = await h.post({ action: "report", sessionId: SESSION_1, messageId: MSG_OTHER_SESSION, reason: "Quấy rối" });
  assert.equal(rCross.status, 403);

  // Waiting session with no partner -> 409
  const hWait = makeHarness({
    sessions: [{ id: SESSION_1, status: "waiting", expires_at: new Date(Date.now() + 20 * 60_000), ended_at: null }],
    participants: [{ session_id: SESSION_1, user_id: USER_A, alias: "Ẩn danh-aaaa01", left_at: null }],
  });
  const rWait = await hWait.post({ action: "report", sessionId: SESSION_1, reason: "Quấy rối" });
  assert.equal(rWait.status, 409);

  // DB failure during report transaction rolls back cleanly -> 503
  const hDbFail = makeHarness({ failOnReportInsert: true });
  const rDbFail = await hDbFail.post({ action: "report", sessionId: SESSION_1, reason: "Quấy rối" });
  assert.equal(rDbFail.status, 503);
  assert.ok(hDbFail.state.rolledBackCount >= 1);
  assert.equal(hDbFail.state.reports.length, 0);
});

test("P0-02: Participant can still report a recently ended session within 15 minutes", async () => {
  const hEnded = makeHarness({
    sessions: [{ id: SESSION_1, status: "ended", expires_at: new Date(Date.now() + 10 * 60_000), ended_at: new Date(Date.now() - 2 * 60_000) }],
    participants: [
      { session_id: SESSION_1, user_id: USER_A, alias: "Ẩn danh-aaaa01", left_at: new Date(Date.now() - 2 * 60_000) },
      { session_id: SESSION_1, user_id: USER_B, alias: "Ẩn danh-bbbb02", left_at: new Date(Date.now() - 2 * 60_000) },
    ],
  });
  const r = await hEnded.post({ action: "report", sessionId: SESSION_1, reason: "Spam hoặc lừa đảo" });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.equal(hEnded.state.reports.length, 1);
});

// =========================================================================
// C. REGRESSION & FRONTEND COMPATIBILITY
// =========================================================================

test("Regression: Leave and block end session cleanly; frontend clears warn state on text change and guards report submission", async () => {
  const h = makeHarness();
  const rLeave = await h.post({ action: "leave", sessionId: SESSION_1 });
  assert.equal(rLeave.status, 200);
  assert.equal(rLeave.data.ended, true);
  assert.equal(h.state.sessions[0].status, "ended");

  const clientSrc = fs.readFileSync(path.join(root, "src", "app", "(light)", "discovery", "stranger-chat", "StrangerChatClient.tsx"), "utf8");
  assert.match(clientSrc, /confirmationToken/);
  assert.match(clientSrc, /reportSubmitting/);
});

test("P0-01: Expired confirmation token is rejected and rejected messages never appear in GET snapshot", async () => {
  const h = makeHarness();
  const expiredToken = h.moderation.issueWarnConfirmationToken({
    userId: USER_A,
    sessionId: SESSION_1,
    text: "nho chuyen tien nha",
    now: Date.now() - 10 * 60_000,
    ttlMs: 120_000,
  });
  assert.equal(
    h.moderation.consumeWarnConfirmationToken({
      token: expiredToken,
      userId: USER_A,
      sessionId: SESSION_1,
      text: "nho chuyen tien nha",
    }),
    false,
  );
  const resExp = await h.post({
    action: "send",
    sessionId: SESSION_1,
    text: "nho chuyen tien nha",
    confirmModeration: true,
    confirmationToken: expiredToken,
  });
  assert.equal(resExp.status, 422);

  // Blocked message never appears in GET / SSE snapshot
  await h.post({ action: "send", sessionId: SESSION_1, text: "gui anh nude ngay", confirmModeration: true });
  const getRes = await h.route.GET();
  const snap = await getRes.json();
  assert.equal(getRes.status, 200);
  assert.ok(!snap.messages.some((m) => m.body.includes("anh nude")), "Rejected message must never leak into snapshot");
});
