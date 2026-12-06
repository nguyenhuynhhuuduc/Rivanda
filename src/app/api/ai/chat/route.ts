import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAiConfig, aiReadiness, type AiRole } from "@/lib/ai/config";
import { buildPrompt, aiSourcesForClient, retrievePublicKnowledge } from "@/lib/ai/knowledge";
import { completeWithProvider } from "@/lib/ai/provider";
import { recordAiSuccess, reserveAiRequest } from "@/lib/ai/rate-limit";
import { resolveClientIp } from "@/lib/client-ip";
import { appUrl } from "@/lib/oauth";

export const dynamic = "force-dynamic";

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const configuredUrl = new URL(appUrl());
    return originUrl.protocol === configuredUrl.protocol && originUrl.host === configuredUrl.host;
  } catch { return false; }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  const config = await getAiConfig();
  const readiness = aiReadiness(config);
  if (!readiness.ready) return NextResponse.json({ error: "Trợ lý AI chưa được cấu hình để trả lời thật." }, { status: 503 });
  const user = await getCurrentUser().catch(() => null);
  const role: AiRole = user?.role === "admin" ? "admin" : user ? "member" : "guest";
  const subjectKey = user?.id ?? `guest:${resolveClientIp(request.headers)}`;
  const limits = { guest: config.dailyGuestLimit || null, member: config.dailyMemberLimit || null, admin: config.dailyAdminLimit, system: config.dailySystemLimit };
  const bucket = await reserveAiRequest(subjectKey, role, limits);
  if (!bucket.ok) {
    const error = bucket.reason === "system"
      ? "Trợ lý AI đã đạt giới hạn sử dụng chung hôm nay. Vui lòng thử lại sau."
      : "Bạn đã dùng hết lượt hỏi AI hôm nay. Hạn mức sẽ được làm mới vào ngày mai.";
    return NextResponse.json({ error, code: bucket.reason === "system" ? "AI_SYSTEM_QUOTA_EXCEEDED" : "AI_PERSONAL_QUOTA_EXCEEDED" }, { status: 429 });
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 }); }
  const message = typeof body === "object" && body !== null && "message" in body ? (body as { message?: unknown }).message : undefined;
  if (typeof message !== "string" || message.trim().length < 1 || message.trim().length > 2_000) {
    return NextResponse.json({ error: "Tin nhắn phải dài từ 1 đến 2.000 ký tự." }, { status: 400 });
  }
  const language = typeof body === "object" && body !== null && (body as { language?: unknown }).language === "en" ? "en" : "vi";
  const rawHistory = typeof body === "object" && body !== null && Array.isArray((body as { history?: unknown }).history)
    ? (body as { history: unknown[] }).history
    : [];
  const history: Array<{ role: "user" | "assistant"; text: string }> = rawHistory.slice(-6).flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    const parsedRole = role === "user" ? "user" : role === "assistant" ? "assistant" : null;
    return parsedRole && typeof text === "string" && text.length <= 2_000
      ? [{ role: parsedRole, text: text.trim() }]
      : [];
  });
  try {
    const context = await retrievePublicKnowledge(message.trim(), user ? { id: user.id, role: user.role } : null);
    const completion = await completeWithProvider(buildPrompt(message.trim(), context, language, history), config);
    const usageRemaining = await recordAiSuccess(subjectKey, role, limits);
    return NextResponse.json({ answer: completion.text, sources: aiSourcesForClient(context.sources), remaining: usageRemaining, provider: completion.provider });
  } catch (error) {
    const code = error instanceof Error ? error.message : "AI_PROVIDER_REQUEST_FAILED";
    console.warn("[ai-chat] provider_failed", { code });
    const allowedCodes = new Set(["AI_PROVIDER_RATE_LIMIT", "AI_PROVIDER_UNAVAILABLE", "AI_PROVIDER_AUTH", "AI_PROVIDER_BAD_REQUEST", "AI_PROVIDER_MODEL_NOT_FOUND", "AI_PROVIDER_EMPTY_RESPONSE", "AI_PROVIDER_TIMEOUT", "AI_PROVIDER_NETWORK", "AI_PROVIDER_REQUEST_FAILED", "AI_PROVIDER_NOT_CONFIGURED"]);
    const safeCode = allowedCodes.has(code) ? code : "AI_PROVIDER_REQUEST_FAILED";
    const status = safeCode === "AI_PROVIDER_RATE_LIMIT" || safeCode === "AI_PROVIDER_UNAVAILABLE" || safeCode === "AI_PROVIDER_MODEL_NOT_FOUND" || safeCode === "AI_PROVIDER_TIMEOUT" || safeCode === "AI_PROVIDER_NETWORK" ? 503 : 502;
    const friendlyError = safeCode === "AI_PROVIDER_RATE_LIMIT"
      ? "Gemini đang đạt hạn mức Free Tier. Vui lòng thử lại sau."
      : safeCode === "AI_PROVIDER_AUTH"
        ? "Provider AI chưa chấp nhận cấu hình hiện tại."
        : "Trợ lý AI đang tạm thời không khả dụng.";
    return NextResponse.json({ error: friendlyError, code: safeCode }, { status });
  }
}
