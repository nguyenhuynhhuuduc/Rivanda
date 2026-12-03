// Không ghi địa chỉ, OTP, token hoặc nội dung email vào log kể cả khi chưa cấu hình SMTP.

import nodemailer from "nodemailer";

function trimmedEnv(key: string): string {
  return (process.env[key] ?? "").trim();
}

type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
};

function readSmtpConfig(): SmtpConfig | null {
  const host = trimmedEnv("SMTP_HOST");
  if (!host) return null;
  const port = Number(trimmedEnv("SMTP_PORT") || "587");
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const user = trimmedEnv("SMTP_USER");
  const pass = trimmedEnv("SMTP_PASSWORD");
  const from = trimmedEnv("EMAIL_FROM") || trimmedEnv("MAIL_FROM") || user;
  if (user && !pass) return null;
  if (!from) return null;
  return { host, port, user, pass, from };
}

function createSmtpTransport(config: SmtpConfig) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
  });
}

function smtpErrorCode(error: unknown): "CONFIGURATION" | "NETWORK" | "TLS" | "AUTHENTICATION" | "UNKNOWN" {
  const code = String((error as { code?: string })?.code ?? "").toUpperCase();
  const responseCode = Number((error as { responseCode?: number })?.responseCode ?? 0);
  const message = String((error as { message?: string })?.message ?? "").toLowerCase();
  if (["CERT_HAS_EXPIRED", "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "ERR_TLS_CERT_ALTNAME_INVALID"].includes(code) || /tls|certificate|handshake/.test(message)) return "TLS";
  if (code === "EAUTH" || responseCode === 535 || /authentication|invalid login|username and password/.test(message)) return "AUTHENTICATION";
  if (["ETIMEDOUT", "ESOCKET", "ECONNECTION", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN"].includes(code) || /timeout|timed out|socket|dns/.test(message)) return "NETWORK";
  return "UNKNOWN";
}

export function mailSenderAddress(): string {
  return trimmedEnv("EMAIL_FROM") || trimmedEnv("MAIL_FROM") || trimmedEnv("SMTP_USER");
}

export function isSmtpConfigured(): boolean {
  return readSmtpConfig() !== null;
}

export type SmtpVerifyResult = { ok: true; code: "OK" } | { ok: false; code: "CONFIGURATION" | "NETWORK" | "TLS" | "AUTHENTICATION" | "UNKNOWN" };

export async function verifySmtpConnection(): Promise<SmtpVerifyResult> {
  const config = readSmtpConfig();
  if (!config) return { ok: false, code: "CONFIGURATION" };
  try {
    await createSmtpTransport(config).verify();
    return { ok: true, code: "OK" };
  } catch (error) {
    return { ok: false, code: smtpErrorCode(error) };
  }
}

export async function sendMail(
  to: string,
  subject: string,
  text: string,
  html?: string,
): Promise<boolean> {
  return (await sendMailDetailed(to, subject, text, html)).status === "sent";
}

export type MailDeliveryResult = { status: "sent" } | { status: "failed" } | { status: "unknown" };

export async function sendMailDetailed(
  to: string,
  subject: string,
  text: string,
  html?: string,
): Promise<MailDeliveryResult> {
  if (!isSmtpConfigured()) {
    return { status: "failed" };
  }
  const config = readSmtpConfig();
  if (!config) return { status: "failed" };
  try {
    await createSmtpTransport(config).sendMail({
      from: config.from,
      to,
      subject,
      text,
      ...(html ? { html } : {}),
    });
    return { status: "sent" };
  } catch (error) {
    console.error("Không gửi được email. Kiểm tra cấu hình SMTP trong biến môi trường.");
    const code = String((error as { code?: string })?.code ?? "").toUpperCase();
    const message = String((error as { message?: string })?.message ?? "").toLowerCase();
    if (["ETIMEDOUT", "ESOCKET", "ECONNECTION", "ECONNRESET"].includes(code) || /timeout|timed out|socket/.test(message)) {
      return { status: "unknown" };
    }
    return { status: "failed" };
  }
}
