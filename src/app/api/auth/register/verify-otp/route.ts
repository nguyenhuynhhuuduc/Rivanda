import { createSession } from "@/lib/auth";
import { headers } from "next/headers";
import { resolveClientIp } from "@/lib/client-ip";
import { reserveVerifyRateLimit, verifyAndConsumePendingOtp } from "@/lib/register-otp";
import { safeNext } from "@/lib/url";
import { createUser, findUserByEmail, isDuplicateError, touchLogin } from "@/lib/users";
import { authPersistenceEnabled, PersistentRegistrationError, verifyAndCompletePersistentRegistration } from "@/lib/auth-persistence";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Dữ liệu xác thực không hợp lệ." }, { status: 400, headers: responseHeaders });
    }

    const sessionId = String(body.sessionId ?? "").trim();
    const email = String(body.email ?? "").trim();
    const otp = String(body.otp ?? "").trim();
    const next = safeNext(String(body.next ?? ""));

    const ip = resolveClientIp(await headers());

    if (authPersistenceEnabled()) {
      try {
        const completed = await verifyAndCompletePersistentRegistration({ sessionId, email, otp, ip });
        await touchLogin(completed.userId);
        await createSession(completed.userId, completed.passwordHash, "otp");
        await logActivity({ userId: completed.userId, action: "security.login_succeeded", detail: "otp" });
        return Response.json({ ok: true, redirectTo: next }, { headers: responseHeaders });
      } catch (error) {
        if (error instanceof PersistentRegistrationError) {
          const status = error.code === "AUTH_RATE_LIMITED" || error.code === "AUTH_OTP_INVALID" ? (error.code === "AUTH_RATE_LIMITED" ? 429 : 400) : error.code === "AUTH_OTP_LOCKED" ? 429 : error.code === "AUTH_EMAIL_EXISTS" ? 409 : error.code === "AUTH_RATE_LIMIT_UNAVAILABLE" ? 503 : 410;
          const message = error.code === "AUTH_EMAIL_EXISTS" ? "Email này đã được đăng ký. Hãy đăng nhập." : error.code === "AUTH_OTP_INVALID" ? "Mã xác thực chưa đúng hoặc đã hết hiệu lực." : error.code === "AUTH_OTP_LOCKED" ? "Phiên xác thực đã bị khóa. Vui lòng yêu cầu mã mới." : error.code === "AUTH_RATE_LIMITED" ? "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau." : "Phiên xác thực không tồn tại hoặc đã hết hạn.";
          return Response.json({ error: message, locked: error.code === "AUTH_OTP_LOCKED", retryAfterSeconds: error.retryAfterSeconds }, { status, headers: responseHeaders });
        }
        return Response.json({ error: "Chưa thể xác thực lúc này. Vui lòng thử lại sau." }, { status: 503, headers: responseHeaders });
      }
    }

    const rate = reserveVerifyRateLimit(ip, sessionId);
    if (!rate.ok) {
      return Response.json(
        { error: rate.error, locked: true, retryAfterSeconds: rate.retryAfterSeconds },
        { status: 429, headers: responseHeaders },
      );
    }

    const verification = verifyAndConsumePendingOtp({ sessionId, email, otp });
    if (!verification.ok) {
      return Response.json(
        { error: verification.error, locked: verification.locked ?? false },
        { status: verification.status, headers: responseHeaders },
      );
    }

    const { firstName, lastName, email: verifiedEmail, passwordHash } = verification.payload;

    if (await findUserByEmail(verifiedEmail)) {
      return Response.json(
        { error: "Email này đã được đăng ký. Hãy đăng nhập." },
        { status: 409, headers: responseHeaders },
      );
    }

    let createdUserId: string;
    let createdPasswordHash: string | null;
    try {
      const user = await createUser({
        email: verifiedEmail,
        passwordHash,
        firstName,
        lastName,
      });
      createdUserId = user.id;
      createdPasswordHash = user.passwordHash;
    } catch (err) {
      if (isDuplicateError(err)) {
        return Response.json(
          { error: "Email này đã được đăng ký. Hãy đăng nhập." },
          { status: 409, headers: responseHeaders },
        );
      }
      return Response.json(
        { error: "Chưa thể tạo tài khoản. Hãy thử lại sau hoặc liên hệ quản trị viên." },
        { status: 500, headers: responseHeaders },
      );
    }

    await touchLogin(createdUserId);
    await createSession(createdUserId, createdPasswordHash, "otp");
    await logActivity({ userId: createdUserId, action: "security.login_succeeded", detail: "otp" });

    return Response.json({ ok: true, redirectTo: next }, { headers: responseHeaders });
  } catch {
    return Response.json(
      { error: "Chưa thể xác thực lúc này. Vui lòng thử lại sau." },
      { status: 500, headers: responseHeaders },
    );
  }
}
