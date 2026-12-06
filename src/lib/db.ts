import mysql from "mysql2/promise";
import type { RowDataPacket } from "mysql2";

function assertQaDatabaseTarget(): void {
  if (process.env.APP_ENV !== "qa" && process.env.APP_ENV !== "full-qa") return;
  const host = process.env.DB_HOST ?? "127.0.0.1";
  const port = Number(process.env.DB_PORT ?? 3306);
  const database = process.env.DB_NAME ?? "";
  const isFullQa = process.env.APP_ENV === "full-qa";
  const expectedPort = isFullQa ? Number(process.env.FULL_QA_EXPECTED_PORT ?? 3338) : 3328;
  const expectedDatabase = isFullQa ? process.env.FULL_QA_EXPECTED_DATABASE : undefined;
  const databasePattern = isFullQa ? /^full_qa_theliems_[a-z0-9_-]+$/i : /^auth_qa_[a-z0-9_-]+$/i;
  const databaseOk = isFullQa && expectedDatabase ? database === expectedDatabase : databasePattern.test(database);
  if (!["127.0.0.1", "localhost", "::1"].includes(host) || port !== expectedPort || !databaseOk) {
    throw new Error("QA_DATABASE_TARGET_REJECTED");
  }
}

assertQaDatabaseTarget();

const qaCloneDbPassword = process.env.APP_ENV === "full-qa" && process.env.FULL_QA_RUNTIME === "clone-3348" && process.env.DB_PASSWORD === "__AI_CLONE_DB_EMPTY__"
  ? ""
  : process.env.DB_PASSWORD ?? "";

if (process.env.APP_ENV === "full-qa" && process.env.FULL_QA_RUNTIME === "clone-3348") {
  console.info(`[qa-runtime] full-qa clone-3348 configured host=${process.env.DB_HOST ?? ""} port=${process.env.DB_PORT ?? ""} database=${process.env.DB_NAME ?? ""} user=${process.env.DB_USER ?? ""} password=${qaCloneDbPassword ? "configured" : "empty"} build=${process.env.FULL_QA_BUILD_VARIANT ?? ""} aiKey=${process.env.GEMINI_API_KEY ? "configured" : "missing"}`);
}

// Giữ một pool duy nhất, kể cả khi Next.js tải lại module ở chế độ dev.
const globalForDb = globalThis as unknown as { pool?: mysql.Pool };

export const pool =
  globalForDb.pool ??
  mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: qaCloneDbPassword,
    database: process.env.DB_NAME ?? "personal_site",
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4",
  });

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

/** Internal QA-only identity check; never exposed through an HTTP route. */
export async function verifyQaDatabaseIdentity(): Promise<void> {
  if (process.env.APP_ENV !== "qa" && process.env.APP_ENV !== "full-qa") return;
  const [rows] = await pool.query<(RowDataPacket & { port: number; database: string })[]>(
    "SELECT @@port AS port, DATABASE() AS database",
  );
  const row = rows[0];
  const expectedPort = process.env.APP_ENV === "full-qa" ? Number(process.env.FULL_QA_EXPECTED_PORT ?? 3338) : 3328;
  if (!row || Number(row.port) !== expectedPort || row.database !== (process.env.DB_NAME ?? "")) {
    throw new Error("QA_DATABASE_IDENTITY_REJECTED");
  }
}
