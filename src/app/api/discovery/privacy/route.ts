import { getCurrentUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { communityPrivacySchemaReady, getCommunityPrivacy } from "@/lib/community-privacy";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  if (!(await communityPrivacySchemaReady())) return Response.json({ ready: false }, { headers });
  return Response.json({ ready: true, privacy: await getCommunityPrivacy(user.id) }, { headers });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401, headers });
  if (!(await communityPrivacySchemaReady())) return Response.json({ error: "Cài đặt riêng tư chưa sẵn sàng." }, { status: 503, headers });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const profileVisibility = body.profileVisibility;
    const allowMessages = body.allowMessages;
    if (profileVisibility !== undefined && !["public", "members", "private"].includes(String(profileVisibility))) throw new Error("profileVisibility");
    if (allowMessages !== undefined && !["mutual", "followers", "nobody"].includes(String(allowMessages))) throw new Error("allowMessages");
    const current = await getCommunityPrivacy(user.id);
    await pool.query(
      `INSERT INTO community_privacy_settings (user_id, profile_visibility, allow_follow, allow_messages, show_online, stranger_chat_opt_in)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE profile_visibility=VALUES(profile_visibility), allow_follow=VALUES(allow_follow), allow_messages=VALUES(allow_messages), show_online=VALUES(show_online), stranger_chat_opt_in=VALUES(stranger_chat_opt_in)`,
      [user.id, profileVisibility ?? current.profileVisibility, body.allowFollow === undefined ? (current.allowFollow ? 1 : 0) : body.allowFollow === true ? 1 : 0, allowMessages ?? current.allowMessages, body.showOnline === undefined ? (current.showOnline ? 1 : 0) : body.showOnline === true ? 1 : 0, body.strangerChatOptIn === undefined ? (current.strangerChatOptIn ? 1 : 0) : body.strangerChatOptIn === true ? 1 : 0],
    );
    return Response.json({ ok: true, privacy: await getCommunityPrivacy(user.id) }, { headers });
  } catch { return Response.json({ error: "Cài đặt riêng tư không hợp lệ." }, { status: 400, headers }); }
}
