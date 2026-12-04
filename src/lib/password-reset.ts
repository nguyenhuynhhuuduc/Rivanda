import { createHash, randomBytes, randomUUID } from "crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "./db";
import { appUrl } from "./oauth";
import { isSmtpConfigured, sendMail } from "./mail";
import { findUserByEmail } from "./users";
import { revokeAllSessionsOnConnection, sessionRegistryEnabled } from "./session-registry";
import { logActivity } from "./activity";
import type { Language } from "./i18n";
import { tr } from "./i18n";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

function resetDiagnostic(id: string, step: string, code = "OK"): void {
  console.error(`[password-reset-diagnostic] id=${id} step=${step} code=${code}`);
}

type ResetRequestResult = "accepted" | "unavailable";

const resetLocks = new Map<string, Promise<void>>();

async function withResetLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const previous = resetLocks.get(userId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.catch(() => undefined).then(() => gate);
  resetLocks.set(userId, tail);
  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    release();
    if (resetLocks.get(userId) === tail) resetLocks.delete(userId);
  }
}

/** Tạo liên kết đặt lại mật khẩu và gửi qua email, không làm lộ email tồn tại. */
export async function requestPasswordReset(email: string, language: Language = "vi"): Promise<ResetRequestResult> {
  // Không tạo token nếu SMTP chưa hợp lệ đầy đủ.
  if (!isSmtpConfigured()) return "unavailable";
  const user = await findUserByEmail(email);
  if (!user || !user.isActive) return "accepted";

  return withResetLock(user.id, async () => {
    // Tối đa 3 yêu cầu mỗi giờ cho một tài khoản. Lock này chỉ bao phủ một process;
    // rate limit persistent/distributed sẽ được xử lý ở Giai đoạn 2.
    const [recent] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS n FROM password_reset_tokens WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)",
      [user.id]
    );
    if (Number(recent[0]?.n ?? 0) >= 3) return "accepted";

    const token = randomBytes(32).toString("hex");
    const tokenId = randomUUID();
    await pool.query(
      "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, (NOW() + INTERVAL 1 HOUR))",
      [tokenId, user.id, hash(token)]
    );
    const link = `${appUrl()}/reset-password?token=${token}`;
    const sent = await sendMail(
      user.email,
      tr(language, "Đặt lại mật khẩu", "Reset your password"),
      `${tr(language, "Xin chào,", "Hello,")}\n\n${tr(language, "Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu. Bấm vào liên kết dưới đây trong vòng 1 giờ:", "You (or someone else) requested a password reset. Open the link below within 1 hour:")}\n\n${link}\n\n${tr(language, "Nếu không phải bạn, hãy bỏ qua email này.", "If you did not request this, you can ignore this email.")}`
    );
    if (sent) return "accepted";

    // Chỉ vô hiệu hóa token vừa tạo, không đụng token của request khác.
    await pool.execute(
      "UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ? AND used_at IS NULL",
      [tokenId]
    );
    return "unavailable";
  });
}

export async function findValidResetToken(token: string): Promise<string | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() LIMIT 1",
    [hash(token)]
  );
  return (rows[0]?.user_id as string | undefined) ?? null;
}

export async function consumeResetToken(token: string, passwordHash: string): Promise<boolean> {
  const diagnosticId = randomUUID();
  resetDiagnostic(diagnosticId, "consume_start");
  const userId = await findValidResetToken(token);
  if (!userId) {
    resetDiagnostic(diagnosticId, "token_lookup", "INVALID_OR_EXPIRED");
    return false;
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Luôn khóa user trước token, cùng thứ tự với luồng đổi mật khẩu.
    const [users] = await connection.execute<RowDataPacket[]>("SELECT id FROM users WHERE id = ? AND is_active = 1 FOR UPDATE", [userId]);
    const [tokens] = await connection.execute<RowDataPacket[]>(
      "SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE", [hash(token), userId]);
    if (!users[0] || !tokens[0]) {
      await connection.rollback();
      resetDiagnostic(diagnosticId, "transaction", "TOKEN_OR_USER_INVALID");
      return false;
    }
    const [passwordUpdate] = await connection.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
    if (Number((passwordUpdate as { affectedRows?: number }).affectedRows ?? 0) !== 1) {
      await connection.rollback();
      resetDiagnostic(diagnosticId, "password_update", "NO_ROW_UPDATED");
      return false;
    }
    const [tokenUpdate] = await connection.execute("UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [userId]);
    if (Number((tokenUpdate as { affectedRows?: number }).affectedRows ?? 0) < 1) {
      await connection.rollback();
      resetDiagnostic(diagnosticId, "token_consume", "NO_TOKEN_CONSUMED");
      return false;
    }
    const revoked = sessionRegistryEnabled() ? await revokeAllSessionsOnConnection(connection, userId, "password_reset") : 0;
    await connection.commit();
    resetDiagnostic(diagnosticId, "transaction_commit", `OK_REVOKED_${revoked}`);
    const activityRecorded = await logActivity({ userId, action: "security.password_reset", detail: "email" });
    resetDiagnostic(diagnosticId, "activity", activityRecorded ? "RECORDED" : "WRITE_FAILED");
    return true;
  } catch (error) {
    await connection.rollback();
    resetDiagnostic(diagnosticId, "transaction", "ROLLED_BACK");
    throw error;
  }
  finally { connection.release(); }
}
