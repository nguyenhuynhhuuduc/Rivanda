const mysql = require("mysql2/promise");
const { discoveryLoader } = require("./discovery-loader.cjs");

(async () => {
  if (process.env.AUTH_SESSION_REGISTRY !== "mysql" || process.env.AUTH_PERSISTENCE !== "mysql" || Number(process.env.AUTH_QA_PORT) === 3306) throw new Error("QA_GUARD");
  const pool = mysql.createPool({ host: process.env.AUTH_QA_HOST || "127.0.0.1", port: Number(process.env.AUTH_QA_PORT), user: process.env.AUTH_QA_USER, password: process.env.AUTH_QA_PASSWORD, database: process.env.AUTH_QA_DATABASE, connectionLimit: 2 });
  const registry = discoveryLoader(pool)("src/lib/session-registry.ts");
  const mode = process.env.AUTH_SESSION_WORK;
  if (mode === "create") {
    const sid = registry.newSessionId();
    await registry.createSessionRecord({ sessionId: sid, userId: process.env.AUTH_QA_USER_ID, expiresAt: new Date(Date.now() + 86400000), authMethod: "password", credentialStamp: "synthetic" });
    console.log(JSON.stringify({ sid }));
  } else if (mode === "validate") {
    console.log(JSON.stringify({ valid: await registry.validateSessionRecord(process.env.AUTH_QA_SID, process.env.AUTH_QA_USER_ID) }));
  } else if (mode === "revoke") {
    console.log(JSON.stringify({ revoked: await registry.revokeSession(process.env.AUTH_QA_SID, process.env.AUTH_QA_USER_ID, "distributed_worker") }));
  } else throw new Error("WORK_INVALID");
  await pool.end();
})().catch(error => { console.error(error.message); process.exitCode = 1; });
