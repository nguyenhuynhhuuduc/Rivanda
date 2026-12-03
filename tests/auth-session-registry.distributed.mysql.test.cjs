const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { spawn } = require("node:child_process");
const mysql = require("mysql2/promise");

const enabled = Boolean(process.env.AUTH_QA_DATABASE && process.env.AUTH_PERSISTENCE === "mysql" && process.env.AUTH_SESSION_REGISTRY === "mysql");
const qa = (name, fn) => test(name, { skip: !enabled }, fn);
let pool, userId;
before(async () => { if (!enabled) return; pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 4 }); userId = crypto.randomUUID(); await pool.execute("INSERT INTO users(id,email,password_hash,first_name,last_name,role,is_active,email_verified_at) VALUES(?,?,NULL,?,?, 'member',1,NULL)", [userId, `${userId}@example.invalid`, "Distributed", "QA"]); });
after(async () => { if (pool) { await pool.execute("DELETE FROM users WHERE id=?", [userId]); await pool.end(); } });
function worker(mode, extra = {}) { return new Promise((resolve, reject) => { const child = spawn(process.execPath, [path.join(__dirname, "helpers", "session-registry-worker.cjs")], { env: { ...process.env, AUTH_SESSION_WORK: mode, AUTH_QA_USER_ID: userId, ...extra }, stdio: ["ignore", "pipe", "pipe"] }); let out = "", err = ""; child.stdout.on("data", b => out += b); child.stderr.on("data", b => err += b); child.on("error", reject); child.on("close", code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(err || `worker_${code}`))); }); }
qa("session create/validate/revoke giữa các Node process độc lập", async () => { const created = await worker("create"); assert.match(created.sid, /^[A-Za-z0-9_-]{43}$/); assert.deepEqual(await worker("validate", { AUTH_QA_SID: created.sid }), { valid: true }); assert.deepEqual(await worker("revoke", { AUTH_QA_SID: created.sid }), { revoked: true }); assert.deepEqual(await worker("validate", { AUTH_QA_SID: created.sid }), { valid: false }); });
