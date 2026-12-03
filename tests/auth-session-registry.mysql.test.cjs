const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");
const { discoveryLoader } = require("./helpers/discovery-loader.cjs");

const enabled = Boolean(process.env.AUTH_QA_DATABASE && process.env.AUTH_SESSION_REGISTRY === "mysql");
const qa = (name, fn) => test(name, { skip: !enabled }, fn);
let pool, registry, userId;
before(async () => {
  if (!enabled) return;
  pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 8 });
  registry = discoveryLoader(pool)("src/lib/session-registry.ts");
  userId = crypto.randomUUID();
  await pool.execute("INSERT INTO users(id,email,password_hash,first_name,last_name,role,is_active,email_verified_at) VALUES(?,?,NULL,?,?, 'member',1,NULL)", [userId, `${userId}@example.invalid`, "QA", "Session"]);
});
after(async () => { if (pool) { await pool.execute("DELETE FROM users WHERE id=?", [userId]); await pool.end(); } });

qa("create/validate/list session và throttle last_active", async () => {
  const sid = registry.newSessionId();
  await registry.createSessionRecord({ sessionId: sid, userId, expiresAt: new Date(Date.now() + 86400000), authMethod: "password", userAgent: "QA Browser", ip: "198.51.100.10", credentialStamp: "synthetic" });
  assert.equal(await registry.validateSessionRecord(sid, userId), true);
  const rows = await registry.listSessions(userId, sid);
  assert.equal(rows.length, 1); assert.equal(rows[0].isCurrent, true); assert.equal(rows[0].authMethod, "password");
  await pool.execute("UPDATE auth_session_registry SET last_active_at=DATE_SUB(NOW(6),INTERVAL 6 MINUTE) WHERE session_digest=UNHEX(SHA2(?,256))", [sid]);
  assert.equal(await registry.validateSessionRecord(sid, userId), true);
  const [[fresh]] = await pool.query("SELECT last_active_at>DATE_SUB(NOW(6),INTERVAL 2 MINUTE) ok FROM auth_session_registry WHERE session_digest=UNHEX(SHA2(?,256))", [sid]);
  assert.equal(Number(fresh.ok), 1);
});

qa("revocation is server-side, owner-scoped and one-time", async () => {
  const sid = registry.newSessionId(); await registry.createSessionRecord({ sessionId: sid, userId, expiresAt: new Date(Date.now()+86400000), credentialStamp: "synthetic" });
  assert.equal(await registry.revokeSession(sid, crypto.randomUUID()), false);
  const [a,b] = await Promise.all([registry.revokeSession(sid,userId,"race_a"), registry.revokeSession(sid,userId,"race_b")]);
  assert.equal([a,b].filter(Boolean).length, 1); assert.equal(await registry.validateSessionRecord(sid,userId), false);
});

qa("reauth grant is bound to session/purpose and cannot replay", async () => {
  const sid = registry.newSessionId(); await registry.createSessionRecord({ sessionId: sid, userId, expiresAt: new Date(Date.now()+86400000), credentialStamp: "synthetic" });
  const grant = await registry.issueReauthGrant(userId,sid,"oauth_unlink");
  assert.equal(await registry.consumeReauthGrant(grant,userId,sid,"password_initialize"), false);
  assert.equal(await registry.consumeReauthGrant(grant,userId,sid,"oauth_unlink"), true);
  assert.equal(await registry.consumeReauthGrant(grant,userId,sid,"oauth_unlink"), false);
});

qa("expired/revoked sessions cleanup is bounded", async () => {
  const sid = registry.newSessionId(); await registry.createSessionRecord({ sessionId: sid, userId, expiresAt: new Date(Date.now()+86400000), credentialStamp: "synthetic" });
  await pool.execute("UPDATE auth_session_registry SET revoked_at=DATE_SUB(NOW(6),INTERVAL 91 DAY),revocation_reason='qa_cleanup' WHERE session_digest=UNHEX(SHA2(?,256))", [sid]);
  assert.equal(await registry.cleanupExpiredSessions(10) >= 1, true);
});
