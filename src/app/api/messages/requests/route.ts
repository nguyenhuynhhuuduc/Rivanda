import { getCurrentUser } from "@/lib/auth";
import { ChatError, listMessageRequests, messengerEnhancementsReady, respondMessageRequest, sendMessageRequest } from "@/lib/chat/store";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  if (!(await messengerEnhancementsReady())) return Response.json({ requests: [], unavailable: true }, { headers });
  return Response.json({ requests: await listMessageRequests(user.id) }, { headers });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
    if (!(await messengerEnhancementsReady())) return Response.json({ error: "Tính năng tin nhắn chờ chưa sẵn sàng." }, { status: 503, headers });
    const body = (await request.json()) as { action?: string; recipientId?: string; requestId?: string };
    if (body.action === "send") return Response.json({ request: await sendMessageRequest(user.id, String(body.recipientId ?? "")) }, { status: 201, headers });
    if (!["accept", "decline", "block"].includes(String(body.action))) return Response.json({ error: "Hành động không hợp lệ." }, { status: 400, headers });
    const result = await respondMessageRequest(user.id, String(body.requestId ?? ""), body.action as "accept" | "decline" | "block");
    return Response.json(result, { headers });
  } catch (e) {
    if (e instanceof ChatError) return Response.json({ error: e.message }, { status: e.status, headers });
    return Response.json({ error: "Không thể xử lý yêu cầu tin nhắn." }, { status: 503, headers });
  }
}
