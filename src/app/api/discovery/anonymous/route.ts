import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { strangerChatSchemaReady, isBlockedEither, reserveChatRate, setBlock } from "@/lib/community-privacy";
import {
  activeStrangerPenalty,
  consumeWarnConfirmationToken,
  isAllowedStrangerReportReason,
  issueWarnConfirmationToken,
  moderateStrangerText,
  recordStrangerViolation,
} from "@/lib/stranger-moderation";
import { clearStrangerTyping, isStrangerPartnerTyping, setStrangerTyping } from "@/lib/stranger-typing";
import { idOf, textOf } from "@/lib/discovery-community/model";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const TERMS_VERSION = "anonymous-v1";
const SESSION_MINUTES = 30;

type SessionRow = RowDataPacket & { id: string; status: string; expires_at: Date; ended_at: Date | null; alias: string; partner_alias: string | null };
type MessageRow = RowDataPacket & { id: string; body: string; sender_alias: string; created_at: Date };

function safeAlias(): string { return `Ẩn danh-${randomUUID().slice(0, 6)}`; }

async function currentSession(userId: string): Promise<SessionRow | null> {
  const [rows] = await pool.query<SessionRow[]>(
    `SELECT s.id, s.status, s.expires_at, s.ended_at, me.alias,
            (SELECT p2.alias FROM stranger_chat_participants p2 WHERE p2.session_id = s.id AND p2.user_id <> me.user_id AND p2.left_at IS NULL LIMIT 1) AS partner_alias
       FROM stranger_chat_sessions s JOIN stranger_chat_participants me ON me.session_id = s.id
      WHERE me.user_id = ? AND me.left_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP(6)
        AND s.status IN ('waiting','matched') ORDER BY s.created_at DESC LIMIT 1`, [idOf(userId)],
  );
  return rows[0] ?? null;
}

async function publicSession(userId: string, includeEnded = true) {
  const [rows] = await pool.query<SessionRow[]>(
    `SELECT s.id, s.status, s.expires_at, s.ended_at, me.alias,
            (SELECT p2.alias FROM stranger_chat_participants p2 WHERE p2.session_id=s.id AND p2.user_id<>me.user_id AND p2.left_at IS NULL LIMIT 1) AS partner_alias
       FROM stranger_chat_sessions s JOIN stranger_chat_participants me ON me.session_id=s.id
      WHERE me.user_id=? AND me.left_at IS NULL
        AND ((s.status IN ('waiting','matched') AND s.expires_at>CURRENT_TIMESTAMP(6))
          OR (${includeEnded ? "s.status IN ('ended','expired') AND s.ended_at>DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 15 MINUTE)" : "0"})
          OR (s.status IN ('waiting','matched') AND s.expires_at<=CURRENT_TIMESTAMP(6)))
      ORDER BY s.created_at DESC LIMIT 1`, [idOf(userId)],
  );
  const row = rows[0];
  if (!row) return { session: null };
  const [messages] = await pool.query<MessageRow[]>(
    `SELECT m.id, m.body, p.alias AS sender_alias, m.created_at
       FROM stranger_chat_messages m
       JOIN stranger_chat_participants p ON p.session_id = m.session_id AND p.user_id = m.sender_user_id
      WHERE m.session_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT 50`, [row.id],
  );
  return {
    session: {
      id: row.id,
      status: (row.expires_at <= new Date() && (row.status === "waiting" || row.status === "matched") ? "expired" : row.status) as "waiting" | "matched" | "ended" | "expired",
      alias: row.alias,
      partnerAlias: row.partner_alias,
      expiresAt: new Date(row.expires_at).toISOString(),
      endedReason: row.status === "expired" ? "peer_skipped" : row.status === "ended" ? "peer_ended" : row.expires_at <= new Date() ? "timeout" : null,
      partnerTyping: isStrangerPartnerTyping(row.id, idOf(userId)),
    },
    messages: messages.reverse().map((message) => ({ id: message.id, body: message.body, senderAlias: message.sender_alias, createdAt: new Date(message.created_at).toISOString() })),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  if (!(await strangerChatSchemaReady())) return Response.json({ error: "Stranger Chat chưa sẵn sàng." }, { status: 503, headers });
  return Response.json(await publicSession(user.id), { headers });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  if (!(await strangerChatSchemaReady())) return Response.json({ error: "Stranger Chat chưa sẵn sàng." }, { status: 503, headers });
  let body: { action?: unknown; sessionId?: unknown; text?: unknown; reason?: unknown; description?: unknown; messageId?: unknown; ageConfirmed?: unknown; termsVersion?: unknown; confirmModeration?: unknown; confirmationToken?: unknown; typing?: unknown };
  try { body = (await request.json()) as typeof body; } catch { return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400, headers }); }
  const action = String(body.action ?? "");
  try {
    if (action === "start") {
      if (body.ageConfirmed !== true || body.termsVersion !== TERMS_VERSION) return Response.json({ error: "Cần xác nhận đủ 18 tuổi và điều khoản Chat với người lạ." }, { status: 400, headers });
      const penalty = await activeStrangerPenalty(user.id);
      if (penalty) return Response.json({ error: `Bạn đang tạm hạn chế Stranger Chat đến ${new Date(penalty.expiresAt).toLocaleString("vi-VN")}.`, penalty }, { status: 403, headers });
      if (!(await reserveChatRate(user.id, "stranger_start", 3, 60))) return Response.json({ error: "Bạn bắt đầu tìm kiếm quá nhanh. Hãy thử lại sau." }, { status: 429, headers });
      await pool.query(
        `INSERT INTO community_privacy_settings (user_id, stranger_chat_opt_in, age_verified_at, stranger_terms_version) VALUES (?, 1, CURRENT_TIMESTAMP(6), ?)
         ON DUPLICATE KEY UPDATE stranger_chat_opt_in=1, age_verified_at=COALESCE(age_verified_at, CURRENT_TIMESTAMP(6)), stranger_terms_version=VALUES(stranger_terms_version)`,
        [user.id, TERMS_VERSION],
      );
      const active = await currentSession(user.id);
      if (active) return Response.json(await publicSession(user.id), { headers });
      const conn = await pool.getConnection();
      let sessionId: string = randomUUID();
      let queueLock = false;
      try {
        const [[lock]] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(?, 5) AS acquired", ["theliems:stranger-chat:queue"]);
        if (Number(lock?.acquired) !== 1) return Response.json({ error: "Hệ thống đang ghép nhiều người cùng lúc. Hãy thử lại sau." }, { status: 503, headers });
        queueLock = true;
        await conn.beginTransaction();
        const [waiting] = await conn.query<RowDataPacket[]>(
          `SELECT s.id FROM stranger_chat_sessions s
            WHERE s.status = 'waiting' AND s.expires_at > CURRENT_TIMESTAMP(6)
            AND NOT EXISTS (SELECT 1 FROM stranger_chat_participants p WHERE p.session_id = s.id AND p.user_id = ?)
            ORDER BY s.created_at ASC LIMIT 10 FOR UPDATE SKIP LOCKED`, [user.id],
        );
        if (waiting[0]?.id) {
          sessionId = String(waiting[0].id);
          const [other] = await conn.query<RowDataPacket[]>("SELECT user_id FROM stranger_chat_participants WHERE session_id = ? AND left_at IS NULL LIMIT 1", [sessionId]);
          if (!other[0] || await isBlockedEither(user.id, String(other[0].user_id))) {
            sessionId = randomUUID();
            await conn.query("INSERT INTO stranger_chat_sessions (id,status,terms_version,expires_at) VALUES (?, 'waiting', ?, DATE_ADD(CURRENT_TIMESTAMP(6), INTERVAL ? MINUTE))", [sessionId, TERMS_VERSION, SESSION_MINUTES]);
          } else {
            await conn.query("INSERT INTO stranger_chat_participants (session_id,user_id,alias) VALUES (?,?,?)", [sessionId, user.id, safeAlias()]);
            await conn.query("UPDATE stranger_chat_sessions SET status='matched' WHERE id=?", [sessionId]);
          }
        } else {
          await conn.query("INSERT INTO stranger_chat_sessions (id,status,terms_version,expires_at) VALUES (?, 'waiting', ?, DATE_ADD(CURRENT_TIMESTAMP(6), INTERVAL ? MINUTE))", [sessionId, TERMS_VERSION, SESSION_MINUTES]);
        }
        const [mine] = await conn.query<RowDataPacket[]>("SELECT 1 FROM stranger_chat_participants WHERE session_id=? AND user_id=? LIMIT 1", [sessionId,user.id]);
        if (!mine.length) await conn.query("INSERT INTO stranger_chat_participants (session_id,user_id,alias) VALUES (?,?,?)", [sessionId,user.id,safeAlias()]);
        await conn.commit();
      } catch (error) { await conn.rollback(); throw error; } finally { if (queueLock) { try { await conn.query("SELECT RELEASE_LOCK(?)", ["theliems:stranger-chat:queue"]); } catch {} } conn.release(); }
      return Response.json(await publicSession(user.id), { headers });
    }

    let sessionId: string;
    try {
      sessionId = idOf(body.sessionId);
    } catch {
      return Response.json({ error: "Mã phiên chat không hợp lệ." }, { status: 400, headers });
    }
    const session = await currentSession(user.id);
    if (action === "report") {
      if (typeof body.reason !== "string") {
        return Response.json({ error: "Hãy chọn lý do báo cáo hợp lệ." }, { status: 400, headers });
      }
      let reason: string;
      try {
        reason = textOf(body.reason, 120, true);
      } catch {
        return Response.json({ error: "Hãy chọn lý do báo cáo hợp lệ." }, { status: 400, headers });
      }
      if (!reason || !isAllowedStrangerReportReason(reason)) {
        return Response.json({ error: "Lý do báo cáo không hợp lệ." }, { status: 400, headers });
      }
      let messageId: string | null = null;
      if (body.messageId !== undefined && body.messageId !== null && body.messageId !== "") {
        try {
          messageId = idOf(body.messageId);
        } catch {
          return Response.json({ error: "Mã tin nhắn không hợp lệ." }, { status: 400, headers });
        }
      }
      if (body.description !== undefined && body.description !== null && typeof body.description !== "string") {
        return Response.json({ error: "Mô tả báo cáo không hợp lệ." }, { status: 400, headers });
      }
      let description: string | null = null;
      if (typeof body.description === "string" && body.description.trim()) {
        try {
          description = textOf(body.description, 500, true);
        } catch {
          return Response.json({ error: "Mô tả báo cáo không hợp lệ." }, { status: 400, headers });
        }
      }
      if (!(await reserveChatRate(user.id, "stranger_report", 5, 300))) {
        return Response.json({ error: "Bạn gửi quá nhiều báo cáo. Hãy thử lại sau." }, { status: 429, headers });
      }
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [participants] = await conn.query<RowDataPacket[]>(
          `SELECT p.session_id, s.status
             FROM stranger_chat_participants p JOIN stranger_chat_sessions s ON s.id=p.session_id
            WHERE p.session_id=? AND p.user_id=?
              AND (p.left_at IS NULL OR s.ended_at>DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 15 MINUTE) OR s.expires_at>DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 15 MINUTE))
            LIMIT 1`,
          [sessionId, user.id],
        );
        if (!participants.length) {
          await conn.rollback();
          return Response.json({ error: "Bạn không thuộc phiên chat này." }, { status: 403, headers });
        }
        const [peers] = await conn.query<RowDataPacket[]>(
          "SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND user_id<>? LIMIT 1",
          [sessionId, user.id],
        );
        if (!peers.length) {
          await conn.rollback();
          return Response.json({ error: "Chưa có đối phương trong phiên chat để báo cáo." }, { status: 409, headers });
        }
        let bodySnapshot: string | null = null;
        if (messageId) {
          const [messageRows] = await conn.query<RowDataPacket[]>(
            "SELECT id, body, sender_user_id FROM stranger_chat_messages WHERE id=? AND session_id=? LIMIT 1",
            [messageId, sessionId],
          );
          if (!messageRows.length) {
            await conn.rollback();
            return Response.json({ error: "Tin nhắn không thuộc phiên chat." }, { status: 403, headers });
          }
          if (String(messageRows[0].sender_user_id).toLowerCase() === user.id.toLowerCase()) {
            await conn.rollback();
            return Response.json({ error: "Không thể tự báo cáo tin nhắn của chính mình." }, { status: 400, headers });
          }
          bodySnapshot = String(messageRows[0].body).slice(0, 2000);
        }
        const [existing] = await conn.query<RowDataPacket[]>(
          `SELECT id FROM stranger_chat_reports
            WHERE session_id=? AND reporter_user_id=? AND ((? IS NULL AND message_id IS NULL) OR message_id=?)
            LIMIT 1 FOR UPDATE`,
          [sessionId, user.id, messageId, messageId],
        );
        if (existing.length) {
          await conn.rollback();
          return Response.json({ error: "Bạn đã báo cáo nội dung này trước đó.", duplicate: true }, { status: 409, headers });
        }
        const reportId = randomUUID();
        await conn.query(
          "INSERT INTO stranger_chat_reports (id,session_id,message_id,reporter_user_id,reason,description) VALUES (?,?,?,?,?,?)",
          [reportId, sessionId, messageId, user.id, reason, description],
        );
        if (messageId && bodySnapshot !== null) {
          await conn.query(
            "INSERT INTO stranger_chat_report_evidence (id,report_id,message_id,body_snapshot) VALUES (?,?,?,?)",
            [randomUUID(), reportId, messageId, bodySnapshot],
          );
        }
        await conn.commit();
        return Response.json({ ok: true }, { headers });
      } catch (error) {
        await conn.rollback().catch(() => {});
        throw error;
      } finally {
        conn.release();
      }
    }
    if (!session || session.id !== sessionId) return Response.json({ error: "Phiên không khả dụng." }, { status: 404, headers });
    if (action === "typing") {
      if (session.status !== "matched") return Response.json({ ok: true }, { headers });
      setStrangerTyping(sessionId, user.id, body.typing === true);
      return Response.json({ ok: true }, { headers });
    }
    if (action === "heartbeat") {
      await pool.query("UPDATE stranger_chat_participants SET last_seen_at=CURRENT_TIMESTAMP(6) WHERE session_id=? AND user_id=? AND left_at IS NULL", [sessionId, user.id]);
      return Response.json(await publicSession(user.id), { headers });
    }
    if (action === "leave" || action === "skip") {
      if (action === "skip" && !(await reserveChatRate(user.id, "stranger_skip", 4, 60))) return Response.json({ error: "Bạn chuyển người quá nhanh. Hãy chờ một chút." }, { status: 429, headers });
      await pool.query<ResultSetHeader>("UPDATE stranger_chat_participants SET left_at=CURRENT_TIMESTAMP(6) WHERE session_id=? AND user_id=?", [sessionId,user.id]);
      await pool.query(`UPDATE stranger_chat_sessions SET status=?, ended_at=CURRENT_TIMESTAMP(6) WHERE id=? AND status NOT IN ('ended','expired')`, [action === "skip" ? "expired" : "ended", sessionId]);
      clearStrangerTyping(sessionId);
      return Response.json({ ok: true, ended: true }, { headers });
    }
    if (action === "send") {
      let text: string;
      try {
        text = textOf(body.text, 2000, true);
      } catch {
        return Response.json({ error: "Tin nhắn không hợp lệ." }, { status: 400, headers });
      }
      if (/https?:\/\//i.test(text) || /<[^>]+>/.test(text)) return Response.json({ error: "Chat với người lạ chỉ nhận tin nhắn văn bản, không link hoặc HTML." }, { status: 400, headers });
      const penalty = await activeStrangerPenalty(user.id);
      if (penalty) return Response.json({ error: "Bạn đang tạm hạn chế gửi tin nhắn Stranger Chat.", penalty }, { status: 403, headers });
      if (!(await reserveChatRate(user.id, "anonymous_send", 20, 60))) return Response.json({ error: "Bạn gửi quá nhanh. Hãy thử lại sau." }, { status: 429, headers });
      const [parts] = await pool.query<RowDataPacket[]>("SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND left_at IS NULL", [sessionId]);
      const mine = parts.some((p) => String(p.user_id).toLowerCase() === user.id.toLowerCase());
      if (!mine || session.status !== "matched") return Response.json({ error: "Chưa ghép được phòng chat." }, { status: 409, headers });
      const moderation = await moderateStrangerText(text);
      if (moderation.action === "block" || moderation.action === "escalate") {
        await recordStrangerViolation({ sessionId, userId: user.id, ruleId: moderation.ruleId, action: moderation.action, body: text });
        return Response.json({ error: moderation.warning, moderation: moderation.action, requiresConfirmation: false }, { status: 422, headers });
      }
      if (moderation.action === "warn") {
        const confirmed =
          body.confirmModeration === true &&
          typeof body.confirmationToken === "string" &&
          consumeWarnConfirmationToken({ token: body.confirmationToken, userId: user.id, sessionId, text });
        if (!confirmed) {
          const confirmationToken = issueWarnConfirmationToken({ userId: user.id, sessionId, text });
          return Response.json(
            { error: moderation.warning, moderation: "warn", requiresConfirmation: true, confirmationToken },
            { status: 422, headers },
          );
        }
      }
      const messageId = randomUUID();
      await pool.query("INSERT INTO stranger_chat_messages (id,session_id,sender_user_id,body,moderation_action) VALUES (?,?,?,?,?)", [messageId, sessionId, user.id, text, moderation.action]);
      if (moderation.action !== "allow") {
        await recordStrangerViolation({ sessionId, userId: user.id, messageId, ruleId: moderation.ruleId, action: moderation.action, body: text });
      }
      return Response.json({ ok: true, moderation: moderation.action }, { headers });
    }
    if (action === "block") {
      const [other] = await pool.query<RowDataPacket[]>("SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND user_id<>? AND left_at IS NULL LIMIT 1", [sessionId, user.id]);
      if (other[0]?.user_id) await setBlock(user.id, String(other[0].user_id), true);
      await pool.query("UPDATE stranger_chat_participants SET left_at=CURRENT_TIMESTAMP(6) WHERE session_id=? AND user_id=?", [sessionId, user.id]);
      await pool.query("UPDATE stranger_chat_sessions SET status='ended', ended_at=CURRENT_TIMESTAMP(6) WHERE id=? AND status NOT IN ('ended','expired')", [sessionId]);
      clearStrangerTyping(sessionId);
      return Response.json({ ok: true, ended: true }, { headers });
    }
    return Response.json({ error: "Thao tác không hợp lệ." }, { status: 400, headers });
  } catch (error) {
    console.error("[stranger-chat] request_failed", { code: error instanceof Error ? error.name : "unknown" });
    return Response.json({ error: "Không thể xử lý yêu cầu Chat với người lạ lúc này." }, { status: 503, headers });
  }
}
