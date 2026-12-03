const mysql = require("mysql2/promise");

async function main() {
  if (!/^auth_qa_[a-z0-9_-]+$/i.test(process.env.AUTH_QA_DATABASE || "") || Number(process.env.AUTH_QA_PORT) === 3306) throw new Error("QA_GUARD");
  const c = await mysql.createConnection({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE });
  let workerPool;
  try {
    if (process.env.AUTH_QA_WORK === "rate") {
      const key = Buffer.from(process.env.AUTH_QA_KEY, "hex");
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await c.beginTransaction();
          await c.execute("INSERT INTO auth_rate_limit_buckets(operation,key_hash,key_version,window_start,window_seconds,hit_count,expires_at) VALUES(?,?,1,NOW(6),900,0,DATE_ADD(NOW(6),INTERVAL 900 SECOND)) ON DUPLICATE KEY UPDATE updated_at=CURRENT_TIMESTAMP(6)", ["qa-concurrent", key]);
          const [rows] = await c.execute("SELECT hit_count FROM auth_rate_limit_buckets WHERE operation='qa-concurrent' AND key_hash=? AND key_version=1 FOR UPDATE", [key]);
          const allowed = Number(rows[0].hit_count) < 1;
          if (allowed) await c.execute("UPDATE auth_rate_limit_buckets SET hit_count=hit_count+1 WHERE operation='qa-concurrent' AND key_hash=? AND key_version=1", [key]);
          await c.commit();
          process.stdout.write(JSON.stringify({ allowed }));
          return;
        } catch (error) {
          try { await c.rollback(); } catch { /* no active transaction */ }
          if (attempt === 2 || !["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code)) throw error;
        }
      }
    } else if (process.env.AUTH_QA_WORK === "oauth") {
      const state = Buffer.from(process.env.AUTH_QA_KEY, "hex");
      const [result] = await c.execute("UPDATE auth_oauth_flows SET status='consumed',consumed_at=NOW(6) WHERE state_hash=? AND status='pending' AND expires_at>NOW(6)", [state]);
      process.stdout.write(JSON.stringify({ affectedRows: Number(result.affectedRows) }));
    } else if (process.env.AUTH_QA_WORK === "password-cas") {
      const { discoveryLoader } = require("./discovery-loader.cjs");
      workerPool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 2 });
      const users = discoveryLoader(workerPool, { "./cyber-ip": { allocateVirtualIp: async () => "10.10.1.10" } })('src/lib/users.ts');
      const ok = await users.setPasswordHash(process.env.AUTH_QA_USER_ID, process.env.AUTH_QA_NEW_HASH, process.env.AUTH_QA_EXPECTED_HASH);
      process.stdout.write(JSON.stringify({ ok: ok === true }));
    } else if (process.env.AUTH_QA_WORK === "reset-consume") {
      const { discoveryLoader } = require("./discovery-loader.cjs");
      workerPool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 2 });
      const reset = discoveryLoader(workerPool, {
        "./oauth": { appUrl: () => "https://qa.example.invalid" },
        "./mail": { isSmtpConfigured: () => true, sendMail: async () => true },
        "./users": { findUserByEmail: async () => null },
      })('src/lib/password-reset.ts');
      const ok = await reset.consumeResetToken(process.env.AUTH_QA_RESET_TOKEN, process.env.AUTH_QA_NEW_HASH);
      process.stdout.write(JSON.stringify({ ok: ok === true }));
    } else if (["otp-start", "otp-verify", "otp-resend"].includes(process.env.AUTH_QA_WORK)) {
      const { discoveryLoader } = require("./discovery-loader.cjs");
      workerPool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 2 });
      const auth = discoveryLoader(workerPool, { "./cyber-ip": { allocateVirtualIp: async () => "10.10.1.10" } })('src/lib/auth-persistence.ts');
      const email = process.env.AUTH_QA_EMAIL;
      if (process.env.AUTH_QA_WORK === "otp-start") {
        const started = await auth.startPersistentRegistration({ firstName: "Distributed", lastName: "QA", email, passwordHash: "synthetic-password-hash", ip: process.env.AUTH_QA_IP || "198.51.100.10" });
        process.stdout.write(JSON.stringify({ sessionId: started.sessionId, email: started.email, otp: started.otp, generation: started.generation }));
      } else if (process.env.AUTH_QA_WORK === "otp-resend") {
        const resent = await auth.resendPersistentRegistration(process.env.AUTH_QA_SESSION_ID, email, process.env.AUTH_QA_IP || "198.51.100.10");
        process.stdout.write(JSON.stringify({ sessionId: resent.sessionId, email: resent.email, otp: resent.otp, generation: resent.generation }));
      } else {
        const verified = await auth.verifyAndCompletePersistentRegistration({ sessionId: process.env.AUTH_QA_SESSION_ID, email, otp: process.env.AUTH_QA_OTP, ip: process.env.AUTH_QA_IP || "198.51.100.10" });
        process.stdout.write(JSON.stringify({ userId: verified.userId, email: verified.email }));
      }
    } else throw new Error("WORK_REQUIRED");
  } finally { if (workerPool) await workerPool.end(); await c.end(); }
}

main().catch(error => { process.stderr.write(error.code || error.message); process.exit(1); });
