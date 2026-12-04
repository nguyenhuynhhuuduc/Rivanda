import { headers } from "next/headers";
import { isSmtpConfigured, sendMail, sendMailDetailed } from "@/lib/mail";
import { hashPassword } from "@/lib/password";
import { resolveClientIp } from "@/lib/client-ip";
import {
  buildOtpEmailContent,
  reserveSendRateLimit,
  createPendingOtpSession,
  maskEmail,
  OTP_TTL_MS,
  rollbackSendRateLimit,
  RESEND_COOLDOWN_MS,
  rollbackPendingOtpSession,
  validateRegisterInput,
} from "@/lib/register-otp";
import { findUserByEmail } from "@/lib/users";
import { authPersistenceEnabled, markRegistrationDelivery, resendPersistentRegistration, startPersistentRegistration, PersistentRegistrationError } from "@/lib/auth-persistence";
import { normalizeLanguage } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

async function clientIp(): Promise<string> {
  const h = await headers();
  return resolveClientIp(h);
}

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400, headers: responseHeaders });
    }
    const language = normalizeLanguage(typeof body.language === "string" ? body.language : undefined);

    if (authPersistenceEnabled() && body.resend === true && typeof body.sessionId === "string") {
      if (!isSmtpConfigured()) return Response.json({ error: "Dịch vụ gửi email xác thực chưa được cấu hình." }, { status: 503, headers: responseHeaders });
      const ip = await clientIp();
      try {
        const pending = await resendPersistentRegistration(String(body.sessionId), String(body.email ?? ""), ip);
        const mail = buildOtpEmailContent(pending.otp, pending.firstName, language);
        const delivery = await sendMailDetailed(pending.email, mail.subject, mail.text, mail.html);
        await markRegistrationDelivery(pending.sessionId, pending.generation, delivery.status);
        if (delivery.status === "failed") return Response.json({ error: "Chưa thể gửi email xác thực lúc này. Vui lòng thử lại sau." }, { status: 503, headers: responseHeaders });
        return Response.json({ ok: true, sessionId: pending.sessionId, maskedEmail: maskEmail(pending.email), expiresInSeconds: Math.max(1, Math.round((pending.otpExpiresAt.getTime() - Date.now()) / 1000)), resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000) }, { headers: responseHeaders });
      } catch (error) {
        if (error instanceof PersistentRegistrationError) {
          const status = error.code === "AUTH_RATE_LIMITED" || error.code === "AUTH_OTP_COOLDOWN" ? 429 : error.code === "AUTH_RATE_LIMIT_UNAVAILABLE" ? 503 : 410;
          return Response.json({ error: "Phiên đăng ký không thể gửi lại mã lúc này.", retryAfterSeconds: error.retryAfterSeconds }, { status, headers: responseHeaders });
        }
        return Response.json({ error: "Chưa thể gửi lại mã xác thực lúc này." }, { status: 503, headers: responseHeaders });
      }
    }

    const validated = validateRegisterInput({
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      password: body.password,
      confirmPassword: body.confirmPassword,
      agree: body.agree,
    });
    if (!validated.ok) {
      return Response.json({ error: validated.error }, { status: 400, headers: responseHeaders });
    }

    // Không bao giờ giả lập gửi email thành công khi chưa cấu hình SMTP
    if (!isSmtpConfigured()) {
      return Response.json(
        {
          error:
            "Dịch vụ gửi email xác thực (SMTP) chưa được cấu hình trên máy chủ. Vui lòng cấu hình SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD và EMAIL_FROM.",
        },
        { status: 503, headers: responseHeaders },
      );
    }

    const { firstName, lastName, email, password } = validated.value;
    const ip = await clientIp();

    if (await findUserByEmail(email)) {
      return Response.json(
        { error: "Email này đã được đăng ký. Hãy đăng nhập." },
        { status: 409, headers: responseHeaders },
      );
    }

    if (authPersistenceEnabled()) {
      try {
        const passwordHash = await hashPassword(password);
        const pending = await startPersistentRegistration({ firstName, lastName, email, passwordHash, ip });
        const mail = buildOtpEmailContent(pending.otp, firstName, language);
        const delivery = await sendMailDetailed(email, mail.subject, mail.text, mail.html);
        await markRegistrationDelivery(pending.sessionId, pending.generation, delivery.status);
        if (delivery.status === "failed") {
          return Response.json({ error: "Chưa thể gửi email xác thực lúc này. Vui lòng thử lại sau." }, { status: 503, headers: responseHeaders });
        }
        return Response.json({
          ok: true,
          sessionId: pending.sessionId,
          maskedEmail: maskEmail(email),
          expiresInSeconds: Math.max(1, Math.round((pending.otpExpiresAt.getTime() - Date.now()) / 1000)),
          resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
        }, { headers: responseHeaders });
      } catch (error) {
        if (error instanceof PersistentRegistrationError) {
          const status = error.code === "AUTH_RATE_LIMITED" || error.code === "AUTH_OTP_COOLDOWN" ? 429 : error.code === "AUTH_RATE_LIMIT_UNAVAILABLE" ? 503 : 409;
          return Response.json({ error: status === 429 ? "Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau." : "Không thể khởi tạo phiên đăng ký lúc này.", retryAfterSeconds: error.retryAfterSeconds }, { status, headers: responseHeaders });
        }
        return Response.json({ error: "Chưa thể xử lý yêu cầu xác thực lúc này." }, { status: 503, headers: responseHeaders });
      }
    }

    const rate = reserveSendRateLimit(email, ip);
    if (!rate.ok) {
      return Response.json(
        { error: rate.error, retryAfterSeconds: rate.retryAfterSeconds },
        { status: 429, headers: responseHeaders },
      );
    }

    let sessionId: string | null = null;
    try {
      const passwordHash = await hashPassword(password);
      const pending = createPendingOtpSession({
        firstName,
        lastName,
        email,
        passwordHash,
        ip,
        rateLimitReserved: true,
        rateReservedAt: rate.reservedAt,
      });
      sessionId = pending.sessionId;
      const mail = buildOtpEmailContent(pending.otp, firstName, language);
      const sent = await sendMail(email, mail.subject, mail.text, mail.html);
      if (!sent) {
        rollbackPendingOtpSession(pending.sessionId, email, ip);
        return Response.json(
          { error: "Chưa thể gửi email xác thực lúc này. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại sau." },
          { status: 503, headers: responseHeaders },
        );
      }

      // Không bao giờ trả OTP ra API response hay ghi log
      return Response.json(
        {
          ok: true,
          sessionId: pending.sessionId,
          maskedEmail: maskEmail(email),
          expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
          resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
        },
        { headers: responseHeaders },
      );
    } catch {
      if (sessionId) rollbackPendingOtpSession(sessionId, email, ip);
      else rollbackSendRateLimit(email, ip, rate.reservedAt);
      throw Error("OTP_SEND_FAILED");
    }
  } catch {
    return Response.json(
      { error: "Chưa thể xử lý yêu cầu xác thực lúc này. Vui lòng thử lại sau." },
      { status: 500, headers: responseHeaders },
    );
  }
}
