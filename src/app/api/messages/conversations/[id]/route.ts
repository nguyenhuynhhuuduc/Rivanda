import { getCurrentUser } from "@/lib/auth";
import { ChatError, hideConversationForUser, messengerEnhancementsReady } from "@/lib/chat/store";

export const dynamic = "force-dynamic";
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401 });
  if (!(await messengerEnhancementsReady())) return Response.json({ error: "Tính năng ẩn hội thoại chưa sẵn sàng." }, { status: 503 });
  try {
    const { id } = await ctx.params;
    await hideConversationForUser(user.id, id);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ChatError) return Response.json({ error: e.message }, { status: e.status });
    return Response.json({ error: "Không thể ẩn cuộc trò chuyện." }, { status: 503 });
  }
}
