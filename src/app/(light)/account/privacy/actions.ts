"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { communityPrivacySchemaReady, getCommunityPrivacy } from "@/lib/community-privacy";

export async function updatePrivacyAction(formData: FormData) {
  const user = await requireUser("/account/privacy");
  if (!(await communityPrivacySchemaReady())) throw new Error("Cài đặt riêng tư chưa sẵn sàng.");
  const visibility = String(formData.get("profileVisibility") || "public");
  const messages = String(formData.get("allowMessages") || "mutual");
  if (!["public", "members", "private"].includes(visibility) || !["mutual", "followers", "nobody"].includes(messages)) throw new Error("Cài đặt riêng tư không hợp lệ.");
  const current = await getCommunityPrivacy(user.id);
  await pool.query(
    `INSERT INTO community_privacy_settings (user_id, profile_visibility, allow_follow, allow_messages, show_online, stranger_chat_opt_in)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE profile_visibility=VALUES(profile_visibility), allow_follow=VALUES(allow_follow), allow_messages=VALUES(allow_messages), show_online=VALUES(show_online), stranger_chat_opt_in=VALUES(stranger_chat_opt_in)`,
    [user.id, visibility, formData.get("allowFollow") === "on" ? 1 : 0, messages, formData.get("showOnline") === "on" ? 1 : 0, current.strangerChatOptIn ? 1 : 0],
  );
  revalidatePath("/account/privacy");
}
