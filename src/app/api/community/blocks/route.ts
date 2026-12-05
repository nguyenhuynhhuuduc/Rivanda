import { getCurrentUser } from "@/lib/auth";
import { idOf } from "@/lib/discovery-community/model";
import { PrivacyError, isBlockedBy, setBlock } from "@/lib/community-privacy";
import { pool } from "@/lib/db";
import type { RowDataPacket } from "mysql2";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  const target = new URL(request.url).searchParams.get("userId");
  if (!target) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.first_name, u.last_name, u.avatar_url, b.created_at
         FROM community_blocks b JOIN users u ON u.id=b.blocked_id
        WHERE b.blocker_id=? ORDER BY b.created_at DESC LIMIT 100`, [user.id],
    );
    return Response.json({ items: rows.map((row) => ({ id: row.id, firstName: row.first_name, lastName: row.last_name, avatarUrl: row.avatar_url, createdAt: new Date(row.created_at).toISOString() })) }, { headers });
  }
  try {
    return Response.json({ blocked: await isBlockedBy(user.id, idOf(target)) }, { headers });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Dữ liệu không hợp lệ." }, { status: 400, headers });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  try {
    const body = (await request.json()) as { userId?: unknown; blocked?: unknown };
    const target = idOf(body.userId);
    if (typeof body.blocked !== "boolean") return Response.json({ error: "Trạng thái không hợp lệ." }, { status: 400, headers });
    await setBlock(user.id, target, body.blocked);
    return Response.json({ ok: true, blocked: body.blocked }, { headers });
  } catch (error) {
    const status = error instanceof PrivacyError ? error.status : 400;
    return Response.json({ error: error instanceof Error ? error.message : "Không cập nhật được cài đặt." }, { status, headers });
  }
}
