"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, destroySession, getCurrentUser } from "@/lib/auth";
import { withAuthLock } from "@/lib/auth-lock";
import { findValidResetToken, consumeResetToken, requestPasswordReset } from "@/lib/password-reset";
import { dummyVerify, hashPassword, verifyPassword } from "@/lib/password";
import { clearAttempts, isBlocked, recordFailure, reserveMemoryRateLimit } from "@/lib/ratelimit";
import { resolveClientIp } from "@/lib/client-ip";
import { authPersistenceEnabled, clearPersistentLoginFailures, isPersistentLoginBlocked, recordPersistentLoginFailure, reservePersistentRateLimit } from "@/lib/auth-persistence";
import { safeNext } from "@/lib/url";
import { logActivity } from "@/lib/activity";
import { getLanguage } from "@/lib/i18n-server";
import {
  findUserByEmail,
  touchLogin,
} from "@/lib/users";

export type AuthState = {
  error?: string;
  values?: { firstName?: string; lastName?: string; email?: string };
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function clientIp(): Promise<string> {
  const h = await headers();
  return resolveClientIp(h);
}

function field(fd: FormData, key: string, max: number): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

export async function loginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = field(fd, "email", 255).toLowerCase();
  const password = String(fd.get("password") ?? "").slice(0, 200);

  const next = safeNext(String(fd.get("next") ?? ""));
  const values = { email };

  if (!email || !password) return { error: "Nhập email và mật khẩu.", values };

  const ip = await clientIp();
  return withAuthLock(`login:${email}:${ip}`, async () => {
    if (authPersistenceEnabled() ? await isPersistentLoginBlocked(email, ip) : await isBlocked(email, ip)) {
      return { error: "Bạn đã thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.", values };
    }

    const user = await findUserByEmail(email);
    let ok = false;
    if (user?.passwordHash) ok = await verifyPassword(password, user.passwordHash);
    else await dummyVerify(password);

    if (!user || !ok || !user.isActive) {
      if (authPersistenceEnabled()) {
        const failure = await recordPersistentLoginFailure(email, ip);
        if (failure.unavailable) return { error: "Dịch vụ xác thực đang tạm thời không khả dụng.", values };
      } else {
        await recordFailure(email, ip);
      }
      return { error: "Email hoặc mật khẩu không đúng.", values };
    }

    if (authPersistenceEnabled()) await clearPersistentLoginFailures(email);
    else await clearAttempts(email);
    await touchLogin(user.id);
    await logActivity({ userId: user.id, action: "security.login_succeeded" });
    try { await createSession(user.id, user.passwordHash, "password"); }
    catch { return { error: "Không thể đăng nhập. Hãy kiểm tra thông tin và thử lại.", values }; }
    redirect(next);
  });
}

export async function registerAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const lastName = field(fd, "lastName", 60);
  const firstName = field(fd, "firstName", 60);
  const email = field(fd, "email", 255).toLowerCase();
  // Chặn hoàn toàn việc bỏ qua xác thực Email OTP bằng gọi trực tiếp Server Action.
  return {
    error: "Vui lòng gửi và xác thực mã OTP qua email trước khi hoàn tất tạo tài khoản.",
    values: { firstName, lastName, email },
  };
}

export async function logoutAction() {
  const current = await getCurrentUser().catch(() => null);
  if (current) {
    try {
      const { markOffline } = await import("@/lib/discovery-community/presence");
      markOffline(current.id);
    } catch { /* không chặn đăng xuất */ }
  }
  await destroySession();
  redirect("/");
}

export async function forgotPasswordAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = field(fd, "email", 255).toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Email chưa đúng định dạng.", values: { email } };

  // Giới hạn theo IP để tránh bị lợi dụng gửi hàng loạt email
  const ip = await clientIp();
  const limit = authPersistenceEnabled()
    ? await reservePersistentRateLimit([
      { operation: "forgot-email", key: email, limit: 3, windowSeconds: 3600 },
      { operation: "forgot-ip", key: ip || "unknown", limit: 10, windowSeconds: 3600 },
    ])
    : reserveMemoryRateLimit("forgot-password", ip, 5);
  if (!limit.ok) {
    return { error: "Bạn đã yêu cầu quá nhiều lần. Hãy thử lại sau ít phút.", values: { email } };
  }
  let result: "accepted" | "unavailable";
  try {
    result = await requestPasswordReset(email, await getLanguage());
  } catch {
    // Keep the response generic even when the DB/SMTP service is unavailable.
    redirect("/forgot-password?error=reset_unavailable");
  }
  if (result === "unavailable") redirect("/forgot-password?error=reset_unavailable");
  redirect("/forgot-password?sent=1");
}

export async function resetPasswordAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { error: "Mật khẩu cần ít nhất 8 ký tự." };
  if (password.length > 128) return { error: "Mật khẩu quá dài (tối đa 128 ký tự)." };
  if (password !== String(fd.get("confirm") ?? "")) return { error: "Hai mật khẩu chưa khớp." };

  if (!/^[a-f0-9]{64}$/.test(token)) return { error: "Liên kết đã hết hạn hoặc không hợp lệ. Hãy yêu cầu lại." };
  const ip = await clientIp();
  const limit = authPersistenceEnabled()
    ? await reservePersistentRateLimit([{ operation: "reset-ip", key: ip || "unknown", limit: 10, windowSeconds: 900 }])
    : reserveMemoryRateLimit("reset-password", ip, 10);
  if (!limit.ok) return { error: "Bạn đã thử quá nhiều lần. Hãy thử lại sau ít phút." };
  // Kiểm tra token trước khi chạy scrypt; consumeResetToken vẫn xác minh lại
  // trong transaction để chống TOCTOU và replay.
  const resetUserId = await findValidResetToken(token);
  if (!resetUserId) return { error: "Liên kết đã hết hạn hoặc không hợp lệ. Hãy yêu cầu lại." };
  if (authPersistenceEnabled()) {
    const accountLimit = await reservePersistentRateLimit([{ operation: "reset-account", key: resetUserId, limit: 10, windowSeconds: 900 }]);
    if (!accountLimit.ok) return { error: "Bạn đã thử quá nhiều lần. Hãy thử lại sau ít phút." };
  }
  const ok = await consumeResetToken(token, await hashPassword(password));
  if (!ok) return { error: "Liên kết đã hết hạn hoặc không hợp lệ. Hãy yêu cầu lại." };
  redirect("/login?reset=1");
}
