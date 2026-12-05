import { getCurrentUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import type { RowDataPacket } from "mysql2";
import { isStrangerPartnerTyping } from "@/lib/stranger-typing";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type SessionRow = RowDataPacket & { id: string; status: string; expires_at: Date; ended_at: Date | null; alias: string; partner_alias: string | null };
type MessageRow = RowDataPacket & { id: string; body: string; sender_alias: string; created_at: Date };

async function snapshot(userId: string) {
  const [sessions] = await pool.query<SessionRow[]>(
    `SELECT s.id, s.status, s.expires_at, s.ended_at, me.alias,
            (SELECT p2.alias FROM stranger_chat_participants p2 WHERE p2.session_id=s.id AND p2.user_id<>me.user_id AND p2.left_at IS NULL LIMIT 1) AS partner_alias
       FROM stranger_chat_sessions s JOIN stranger_chat_participants me ON me.session_id=s.id
      WHERE me.user_id=? AND me.left_at IS NULL
        AND ((s.status IN ('waiting','matched') AND s.expires_at>CURRENT_TIMESTAMP(6))
          OR (s.status IN ('ended','expired') AND s.ended_at>DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 15 MINUTE))
          OR (s.status IN ('waiting','matched') AND s.expires_at<=CURRENT_TIMESTAMP(6)))
      ORDER BY s.created_at DESC LIMIT 1`, [userId],
  );
  const row = sessions[0];
  if (!row) return { session: null, messages: [] };
  const [messages] = await pool.query<MessageRow[]>(
    `SELECT m.id, m.body, p.alias AS sender_alias, m.created_at
       FROM stranger_chat_messages m JOIN stranger_chat_participants p ON p.session_id=m.session_id AND p.user_id=m.sender_user_id
      WHERE m.session_id=? ORDER BY m.created_at DESC, m.id DESC LIMIT 50`, [row.id],
  );
  return {
    session: {
      id: row.id,
      status: (row.expires_at <= new Date() && (row.status === "waiting" || row.status === "matched") ? "expired" : row.status) as "waiting" | "matched" | "ended" | "expired",
      alias: row.alias,
      partnerAlias: row.partner_alias,
      expiresAt: new Date(row.expires_at).toISOString(),
      endedReason: row.status === "expired" ? "peer_skipped" : row.status === "ended" ? "peer_ended" : row.expires_at <= new Date() ? "timeout" : null,
      partnerTyping: isStrangerPartnerTyping(row.id, userId),
    },
    messages: messages.reverse().map((m) => ({ id: m.id, body: m.body, senderAlias: m.sender_alias, createdAt: new Date(m.created_at).toISOString() })),
  };
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = async () => {
        if (closed) return;
        try {
          const payload = await snapshot(user.id);
          const event = payload.session?.status === "ended" || payload.session?.status === "expired" ? "session-ended" : "snapshot";
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
        }
        catch { /* connection will reconnect */ }
      };
      void send();
      timer = setInterval(() => void send(), 2500);
      request.signal.addEventListener("abort", () => { closed = true; if (timer) clearInterval(timer); try { controller.close(); } catch {} });
    },
    cancel() { closed = true; if (timer) clearInterval(timer); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "private, no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no", Vary: "Cookie" } });
}
