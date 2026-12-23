import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { pool } from "@/lib/db";
import { idOf, textOf } from "@/lib/discovery-community/model";
import { randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { normalizeStrangerText } from "@/lib/stranger-moderation";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

async function moderatorOrAdmin() {
  const user = await getCurrentUser();
  return user && can(user.role, "report.handle") ? user : null;
}

export async function GET() {
  const user = await moderatorOrAdmin();
  if (!user) return Response.json({ error: "Không có quyền." }, { status: 403, headers });
  const [reports] = await pool.query<RowDataPacket[]>(
    `SELECT r.id, r.session_id, r.message_id, r.reason, r.description, r.status, r.created_at,
            e.body_snapshot
       FROM stranger_chat_reports r
       LEFT JOIN stranger_chat_report_evidence e ON e.report_id=r.id
      WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 100`,
  );
  const [[summary]] = await pool.query<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM stranger_chat_sessions WHERE status IN ('waiting','matched') AND expires_at>CURRENT_TIMESTAMP(6)) AS active_sessions,
       (SELECT COUNT(*) FROM stranger_chat_sessions WHERE status='waiting' AND expires_at>CURRENT_TIMESTAMP(6)) AS waiting,
       (SELECT COUNT(*) FROM stranger_chat_reports WHERE status='open') AS open_reports,
        (SELECT COUNT(*) FROM stranger_chat_penalties WHERE lifted_at IS NULL AND expires_at>CURRENT_TIMESTAMP(6)) AS penalties,
       (SELECT COUNT(*) FROM stranger_chat_violations WHERE created_at>DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 24 HOUR)) AS violations`,
  );
  const [rules] = await pool.query<RowDataPacket[]>("SELECT id, phrase, language_code, severity, action, enabled FROM stranger_chat_moderation_rules ORDER BY updated_at DESC LIMIT 200");
  const [violations] = await pool.query<RowDataPacket[]>("SELECT id, session_id, message_id, action, created_at FROM stranger_chat_violations ORDER BY created_at DESC LIMIT 100");
  const [penalties] = await pool.query<RowDataPacket[]>("SELECT id, user_id, reason, expires_at, lifted_at, created_at FROM stranger_chat_penalties ORDER BY created_at DESC LIMIT 100");
  return Response.json({
    summary,
    reports: reports.map((r) => ({ id: r.id, sessionId: r.session_id, messageId: r.message_id, reason: r.reason, description: r.description, status: r.status, evidence: r.body_snapshot, createdAt: new Date(r.created_at).toISOString() })),
    rules,
    violations: violations.map((v) => ({ id: v.id, sessionId: v.session_id, messageId: v.message_id, action: v.action, createdAt: new Date(v.created_at).toISOString() })),
    penalties: penalties.map((p) => ({ id: p.id, userId: p.user_id, reason: p.reason, expiresAt: new Date(p.expires_at).toISOString(), liftedAt: p.lifted_at ? new Date(p.lifted_at).toISOString() : null, createdAt: new Date(p.created_at).toISOString() })),
  }, { headers });
}

export async function POST(request: Request) {
  const user = await moderatorOrAdmin();
  if (!user) return Response.json({ error: "Không có quyền." }, { status: 403, headers });
  let body: { action?: unknown; reportId?: unknown; decision?: unknown; note?: unknown; penaltyMinutes?: unknown; phrase?: unknown; ruleAction?: unknown; languageCode?: unknown; severity?: unknown; ruleId?: unknown; enabled?: unknown; penaltyId?: unknown };
  try { body = (await request.json()) as typeof body; } catch { return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400, headers }); }
  if (body.action === "rule_upsert") {
    if (!can(user.role, "settings.manage")) return Response.json({ error: "Chỉ quản trị viên mới được chỉnh sửa quy tắc." }, { status: 403, headers });
    const phrase = textOf(body.phrase, 120, true);
    const action = String(body.ruleAction ?? "warn");
    if (!phrase || !["warn", "block", "escalate"].includes(action)) return Response.json({ error: "Quy tắc không hợp lệ." }, { status: 400, headers });
    await pool.query("INSERT INTO stranger_chat_moderation_rules (id,phrase,normalized_phrase,language_code,severity,action,created_by) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE phrase=VALUES(phrase), language_code=VALUES(language_code), severity=VALUES(severity), action=VALUES(action), enabled=1", [randomUUID(), phrase, normalizeStrangerText(phrase), textOf(body.languageCode, 8, true) || "und", textOf(body.severity, 8, true) || "medium", action, user.id]);
    return Response.json({ ok: true }, { headers });
  }
  if (body.action === "rule_toggle") {
    if (!can(user.role, "settings.manage")) return Response.json({ error: "Chỉ quản trị viên mới được chỉnh sửa quy tắc." }, { status: 403, headers });
    if (typeof body.ruleId !== "string" || typeof body.enabled !== "boolean") return Response.json({ error: "Quy tắc không hợp lệ." }, { status: 400, headers });
    await pool.query("UPDATE stranger_chat_moderation_rules SET enabled=? WHERE id=?", [body.enabled ? 1 : 0, idOf(body.ruleId)]);
    return Response.json({ ok: true }, { headers });
  }
  if (body.action === "penalty_lift") {
    if (typeof body.penaltyId !== "string") return Response.json({ error: "Mã hạn chế không hợp lệ." }, { status: 400, headers });
    const penaltyId = idOf(body.penaltyId);
    const [result] = await pool.query<ResultSetHeader>("UPDATE stranger_chat_penalties SET lifted_at=CURRENT_TIMESTAMP(6) WHERE id=? AND lifted_at IS NULL", [penaltyId]);
    if (result.affectedRows) await logActivity({ userId: user.id, action: "stranger.penalty_lifted", targetType: "stranger_penalty", targetId: penaltyId, detail: "restriction_lifted" });
    return Response.json({ ok: true, changed: result.affectedRows > 0 }, { headers });
  }
  if (typeof body.reportId !== "string") return Response.json({ error: "Thiếu mã báo cáo." }, { status: 400, headers });
  let reportId: string;
  try { reportId = idOf(body.reportId); } catch { return Response.json({ error: "Mã báo cáo không hợp lệ." }, { status: 400, headers }); }
  const decision = String(body.decision ?? "");
  if (!(["dismiss", "review", "action", "penalize"] as string[]).includes(decision)) return Response.json({ error: "Quyết định không hợp lệ." }, { status: 400, headers });
  const note = body.note ? textOf(body.note, 500, true) : null;
  const conn = await pool.getConnection();
  let committed = false;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>("SELECT reporter_user_id, session_id, status FROM stranger_chat_reports WHERE id=? FOR UPDATE", [reportId]);
    if (!rows[0] || rows[0].status !== "open") {
      await conn.rollback();
      return Response.json({ error: "Báo cáo không còn chờ xử lý." }, { status: 409, headers });
    }
    const status = decision === "dismiss" ? "dismissed" : decision === "review" ? "reviewed" : "actioned";
    await conn.query("UPDATE stranger_chat_reports SET status=?, handled_by=?, handled_at=CURRENT_TIMESTAMP(6) WHERE id=?", [status, user.id, reportId]);
    if (decision === "penalize") {
      const [participant] = await conn.query<RowDataPacket[]>("SELECT user_id FROM stranger_chat_participants WHERE session_id=? AND user_id<>? ORDER BY joined_at LIMIT 1", [rows[0].session_id, rows[0].reporter_user_id]);
      const target = participant[0]?.user_id;
      const minutes = Math.min(1440, Math.max(30, Number(body.penaltyMinutes) || 30));
      if (target) await conn.query("INSERT INTO stranger_chat_penalties (id,user_id,reason,expires_at,created_by) VALUES (?,?,?,DATE_ADD(CURRENT_TIMESTAMP(6), INTERVAL ? MINUTE),?)", [randomUUID(), target, note || "Vi phạm quy tắc Stranger Chat", minutes, user.id]);
    }
    await conn.commit();
    committed = true;
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    if (!committed) await conn.rollback().catch(() => {});
    console.error("[admin-stranger-chat] decision_failed", { code: error instanceof Error ? error.name : "unknown" });
    return Response.json({ error: "Không thể xử lý báo cáo lúc này." }, { status: 503, headers });
  } finally {
    if (!committed) await conn.rollback().catch(() => {});
    conn.release();
  }
}
