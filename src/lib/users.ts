import { randomUUID } from "crypto";
import path from "path";
import { unlink } from "fs/promises";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "./db";
import { allocateVirtualIp } from "./cyber-ip";
import type { OAuthProfile, Provider } from "./oauth";
import { authPersistenceEnabled } from "./auth-persistence";
import { revokeAllSessionsOnConnection, sessionRegistryEnabled } from "./session-registry";

// Keep this module usable by the isolated auth tests without importing the
// upload/chat implementations (the paths are the same canonical namespaces).
const MEMBER_UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(typeof process.cwd === "function" ? process.cwd() : ".", "uploads");
const MEMBER_PROFILE_COVER_DIR = path.join(MEMBER_UPLOAD_DIR, "profile-covers");
const MEMBER_DOC_DIR = path.join(MEMBER_UPLOAD_DIR, "documents");
const MEMBER_CHAT_ATTACH_DIR = path.join(MEMBER_UPLOAD_DIR, "chat-attachments");

import type { Role } from "./permissions";
export type { Role };

export type DbUser = {
  id: string;
  email: string;
  passwordHash: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: Role;
  isActive: boolean;
  emailVerifiedAt: Date | null;
};

type UserRow = RowDataPacket & {
  id: string;
  email: string;
  password_hash: string | null;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  role: Role;
  is_active: number;
  email_verified_at?: Date | null;
};

const map = (r: UserRow): DbUser => ({
  id: r.id,
  email: r.email,
  passwordHash: r.password_hash,
  firstName: r.first_name,
  lastName: r.last_name,
  avatarUrl: r.avatar_url,
  role: r.role,
  isActive: r.is_active === 1,
  emailVerifiedAt: r.email_verified_at ?? null,
});

// Tên Việt: Họ đứng trước, Tên đứng sau.
export function displayName(u: { firstName: string; lastName: string }): string {
  return [u.lastName, u.firstName].filter(Boolean).join(" ");
}

export function isDuplicateError(err: unknown): boolean {
  return (err as { code?: string })?.code === "ER_DUP_ENTRY";
}

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const [rows] = await pool.execute<UserRow[]>(
    "SELECT * FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  return rows[0] ? map(rows[0]) : null;
}

export async function findUserById(id: string): Promise<DbUser | null> {
  const [rows] = await pool.execute<UserRow[]>(
    "SELECT * FROM users WHERE id = ? LIMIT 1",
    [id]
  );
  return rows[0] ? map(rows[0]) : null;
}

export async function createUser(input: {
  email: string;
  passwordHash: string | null;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
}): Promise<DbUser> {
  const id = randomUUID();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT INTO users (id, email, password_hash, first_name, last_name, avatar_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, input.email, input.passwordHash, input.firstName, input.lastName, input.avatarUrl ?? null]
    );
    await allocateVirtualIp(connection, id);
    const [rows] = await connection.execute<UserRow[]>("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
    if (!rows[0]) throw new Error("Không tạo được tài khoản");
    await connection.commit();
    return map(rows[0]);
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

export async function touchLogin(id: string): Promise<void> {
  await pool.execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [id]);
}

export type OAuthResult =
  | { ok: true; user: DbUser }
  | { ok: false; reason: "email_exists" | "no_email" | "disabled" | "unverified_email" };

export async function loginWithOAuth(
  provider: Provider,
  profile: OAuthProfile
): Promise<OAuthResult> {
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(profile.id)) throw new Error("Danh tính OAuth không hợp lệ.");
  // 1. Đã từng đăng nhập bằng nhà cung cấp này
  const [found] = await pool.execute<UserRow[]>(
    `SELECT u.* FROM user_identities i
       JOIN users u ON u.id = i.user_id
      WHERE i.provider = ? AND i.provider_user_id = ? LIMIT 1`,
    [provider, profile.id]
  );
  if (found[0]) {
    const u = map(found[0]);
    return u.isActive ? { ok: true, user: u } : { ok: false, reason: "disabled" };
  }

  if (!profile.email) return { ok: false, reason: "no_email" };
  const email = profile.email.trim().toLowerCase();
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: "no_email" };
  if (provider === "google" && !profile.emailVerified) return { ok: false, reason: "unverified_email" };

  // Không tự gộp chỉ vì email trùng: tài khoản local chưa có bước xác minh email.
  const existing = await findUserByEmail(email);
  if (existing) {
    if (!existing.isActive) return { ok: false, reason: "disabled" };
    return { ok: false, reason: "email_exists" };
  }

  // 3. Tạo tài khoản mới
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const id = randomUUID();
    if (authPersistenceEnabled()) {
      await connection.execute(
        "INSERT INTO users (id, email, password_hash, first_name, last_name, avatar_url, role, email_verified_at) VALUES (?, ?, NULL, ?, ?, ?, 'member', ?)",
        [id, email, (profile.firstName || "Thành viên").slice(0, 60), profile.lastName.slice(0, 60), profile.avatarUrl, provider === "google" && profile.emailVerified ? new Date() : null]
      );
    } else {
      await connection.execute(
        "INSERT INTO users (id, email, password_hash, first_name, last_name, avatar_url, role) VALUES (?, ?, NULL, ?, ?, ?, 'member')",
        [id, email, (profile.firstName || "Thành viên").slice(0, 60), profile.lastName.slice(0, 60), profile.avatarUrl]
      );
    }
    await connection.execute("INSERT INTO user_identities (provider, provider_user_id, user_id) VALUES (?, ?, ?)", [provider, profile.id, id]);
    await allocateVirtualIp(connection, id);
    const [created] = await connection.execute<UserRow[]>("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
    if (!created[0]) throw new Error("Không tạo được tài khoản OAuth.");
    await connection.commit();
    return { ok: true, user: map(created[0]) };
  } catch (err) {
    await connection.rollback();
    // Một callback khác có thể đã tạo cùng identity; chỉ dùng đúng identity đó.
    if (isDuplicateError(err)) {
      const [linked] = await pool.execute<UserRow[]>(
        "SELECT u.* FROM user_identities i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.provider_user_id = ? LIMIT 1", [provider, profile.id]
      );
      if (linked[0]) { const u = map(linked[0]); return u.isActive ? { ok: true, user: u } : { ok: false, reason: "disabled" }; }
      return { ok: false, reason: "email_exists" };
    }
    throw err;
  } finally { connection.release(); }
}

/** Only call after an explicit OAuth link flow bound to the current website session. */
export async function linkOAuthIdentity(userId: string, provider: Provider, profile: OAuthProfile): Promise<{ ok: true } | { ok: false; reason: "disabled" | "identity_in_use" | "provider_linked" }> {
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(profile.id)) throw new Error("Danh tính OAuth không hợp lệ.");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Serialize all linking requests for this account without adding/rebuilding schema.
    const [users] = await connection.execute<RowDataPacket[]>("SELECT id FROM users WHERE id = ? AND is_active = 1 FOR UPDATE", [userId]);
    if (!users[0]) { await connection.rollback(); return { ok: false, reason: "disabled" }; }
    const [identities] = await connection.execute<RowDataPacket[]>("SELECT provider_user_id FROM user_identities WHERE user_id = ? AND provider = ? FOR UPDATE", [userId, provider]);
    if (identities.length) {
      await connection.rollback();
      return identities.length === 1 && identities[0].provider_user_id === profile.id ? { ok: true } : { ok: false, reason: "provider_linked" };
    }
    // Global PK(provider, provider_user_id) prevents stealing another user's identity,
    // including simultaneous link/create callbacks. Do not UPDATE identity ownership.
    await connection.execute("INSERT INTO user_identities (provider, provider_user_id, user_id) VALUES (?, ?, ?)", [provider, profile.id, userId]);
    await connection.commit();
    return { ok: true };
  } catch (error) {
    await connection.rollback();
    if (isDuplicateError(error)) return { ok: false, reason: "identity_in_use" };
    throw error;
  } finally { connection.release(); }
}

export async function linkedOAuthProviders(userId: string): Promise<Provider[]> {
  const [rows] = await pool.execute<RowDataPacket[]>("SELECT DISTINCT provider FROM user_identities WHERE user_id = ?", [userId]);
  return rows.map(r => r.provider).filter((p): p is Provider => p === "google" || p === "facebook");
}

export async function oauthIdentityBelongsTo(userId: string, provider: Provider, providerUserId: string): Promise<boolean> {
  const [rows] = await pool.execute<RowDataPacket[]>("SELECT 1 FROM user_identities WHERE user_id=? AND provider=? AND provider_user_id=? LIMIT 1", [userId, provider, providerUserId]);
  return rows.length === 1;
}

export async function unlinkOAuthIdentity(userId: string, provider: Provider): Promise<{ ok: true } | { ok: false; reason: "disabled" | "last_method" | "not_linked" }> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [users] = await connection.execute<RowDataPacket[]>("SELECT id,password_hash,is_active FROM users WHERE id=? FOR UPDATE", [userId]);
    if (!users[0]?.is_active) { await connection.rollback(); return { ok: false, reason: "disabled" }; }
    const [identity] = await connection.execute<RowDataPacket[]>("SELECT provider FROM user_identities WHERE user_id=? AND provider=? FOR UPDATE", [userId, provider]);
    if (!identity.length) { await connection.rollback(); return { ok: false, reason: "not_linked" }; }
    const [methods] = await connection.execute<RowDataPacket[]>("SELECT COUNT(*) AS n FROM user_identities WHERE user_id=?", [userId]);
    if (!users[0].password_hash && Number(methods[0]?.n ?? 0) <= 1) { await connection.rollback(); return { ok: false, reason: "last_method" }; }
    await connection.execute("DELETE FROM user_identities WHERE user_id=? AND provider=?", [userId, provider]);
    await connection.commit();
    return { ok: true };
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}

// ===== Hồ sơ và tài khoản =====
export type PublicProfile = {
  id: string; firstName: string; lastName: string; displayName: string;
  avatarUrl: string | null; bio: string | null; role: Role; createdAt: Date;
};

export async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, first_name, last_name, avatar_url, bio, role, created_at FROM users WHERE id = ? AND is_active = 1 LIMIT 1", [id]);
  const r = rows[0];
  if (!r) return null;
  const u = { firstName: r.first_name as string, lastName: r.last_name as string };
  return {
    id: r.id as string, ...u, displayName: displayName(u), avatarUrl: (r.avatar_url as string | null) ?? null,
    bio: (r.bio as string | null) ?? null, role: r.role as Role, createdAt: r.created_at as Date,
  };
}

export async function updateProfile(
  id: string, input: { firstName: string; lastName: string; bio: string | null; avatarUrl?: string | null }, executor: Pick<PoolConnection,"query"> = pool
): Promise<void> {
  if (input.avatarUrl !== undefined) {
    await executor.query("UPDATE users SET first_name = ?, last_name = ?, bio = ?, avatar_url = ? WHERE id = ?",
      [input.firstName, input.lastName, input.bio, input.avatarUrl, id]);
  } else {
    await executor.query("UPDATE users SET first_name = ?, last_name = ?, bio = ? WHERE id = ?",
      [input.firstName, input.lastName, input.bio, id]);
  }
}

export async function getAvatarAndBio(id: string): Promise<{ avatarUrl: string | null; bio: string | null }> {
  const [rows] = await pool.query<RowDataPacket[]>("SELECT avatar_url, bio FROM users WHERE id = ?", [id]);
  return { avatarUrl: (rows[0]?.avatar_url as string | null) ?? null, bio: (rows[0]?.bio as string | null) ?? null };
}

/**
 * Update a password only if the caller still observed the expected credential.
 * The compare-and-swap condition is required for multi-process deployments;
 * the optional value preserves the legacy unconditional helper contract.
 */
export async function setPasswordHash(id: string, hash: string, expectedHash?: string | null): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [updated] = expectedHash === undefined
      ? await connection.execute<any>("UPDATE users SET password_hash = ? WHERE id = ?", [hash, id])
      : await connection.execute<any>("UPDATE users SET password_hash = ? WHERE id = ? AND password_hash <=> ?", [hash, id, expectedHash]);
    if (Number(updated.affectedRows) !== 1) {
      await connection.rollback();
      return false;
    }
    await connection.execute("UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [id]);
    if (sessionRegistryEnabled()) await revokeAllSessionsOnConnection(connection, id, "password_changed");
    await connection.commit();
    return true;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

export async function setUserRole(id: string, role: Role): Promise<void> {
  await pool.query("UPDATE users SET role = ? WHERE id = ?", [role, id]);
}

export type MemberDeletionResult = {
  deletedRows: number;
  files: { root: string; name: string }[];
};

/**
 * Permanently removes a member and only data owned by that member.  The
 * operation is deliberately explicit (rather than disabling FK checks) so a
 * schema drift or an unexpected reference aborts the transaction safely.
 */
export async function deleteMemberAccount(targetId: string, actorId: string): Promise<MemberDeletionResult> {
  // Emergency media-recovery hold: block every server-side entry point until
  // the selective restore and postflight checks are complete.
  throw new Error("MEMBER_DELETION_TEMPORARILY_DISABLED");
  if (!/^[0-9a-f-]{36}$/i.test(targetId) || targetId === actorId) throw new Error("Không thể xóa tài khoản này.");
  const connection = await pool.getConnection();
  const files: { root: string; name: string }[] = [];
  let deletedRows = 0;
  const tables = new Map<string, boolean>();
  const hasTable = async (name: string) => {
    if (!tables.has(name)) {
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1", [name]);
      tables.set(name, rows.length > 0);
    }
    return tables.get(name) === true;
  };
  const del = async (table: string, where: string, params: (string | number | null)[]) => {
    if (!(await hasTable(table))) return;
    const [result] = await connection.execute<any>(`DELETE FROM \`${table}\` WHERE ${where}`, params);
    deletedRows += Number(result.affectedRows ?? 0);
  };
  const nul = async (table: string, column: string, where: string, params: (string | number | null)[]) => {
    if (!(await hasTable(table))) return;
    const [result] = await connection.execute<any>(`UPDATE \`${table}\` SET \`${column}\` = NULL WHERE ${where}`, params);
    deletedRows += Number(result.affectedRows ?? 0);
  };
  try {
    await connection.beginTransaction();
    const [targetRows] = await connection.execute<RowDataPacket[]>(
      "SELECT id, role, email, avatar_url FROM users WHERE id = ? FOR UPDATE", [targetId]);
    const target = targetRows[0];
    if (!target || target.role !== "member") throw new Error("Chỉ có thể xóa tài khoản Member.");

    // Legacy photos/status updates are also the JourneyStory/Home source of
    // truth. Hard-deleting their owner would make public media unreachable
    // even when the files still exist on the Volume. Require an explicit
    // content-transfer/archive workflow before deleting such a member.
    if (await hasTable("photos")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM photos WHERE uploader_id = ?", [targetId]);
      if (Number(rows[0]?.n ?? 0) > 0) throw new Error("MEMBER_HAS_JOURNEYSTORY_MEDIA");
    }
    if (await hasTable("status_updates")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM status_updates WHERE author_id = ?", [targetId]);
      if (Number(rows[0]?.n ?? 0) > 0) throw new Error("MEMBER_HAS_JOURNEYSTORY_CONTENT");
    }

    // Collect owned files before removing their database references. Names are
    // constrained to the generated upload formats; no user supplied path is
    // ever joined to the filesystem.
    if (await hasTable("photos")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT image_file, thumb_file FROM photos WHERE uploader_id = ?", [targetId]);
      for (const row of rows) for (const name of [row.image_file, row.thumb_file]) if (typeof name === "string" && /^[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i.test(name)) files.push({ root: MEMBER_UPLOAD_DIR, name });
    }
    if (await hasTable("documents")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT stored_file FROM documents WHERE uploader_id = ?", [targetId]);
      for (const row of rows) if (typeof row.stored_file === "string" && /^[0-9a-f-]{36}\.[a-z0-9]{1,8}$/i.test(row.stored_file)) files.push({ root: MEMBER_DOC_DIR, name: row.stored_file });
    }
    if (await hasTable("posts")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT cover_file FROM posts WHERE author_id = ?", [targetId]);
      for (const row of rows) if (typeof row.cover_file === "string" && /^[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i.test(row.cover_file)) files.push({ root: MEMBER_UPLOAD_DIR, name: row.cover_file });
    }
    if (await hasTable("community_media")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT image_file, thumb_file, medium_file FROM community_media WHERE owner_id = ?", [targetId]);
      for (const row of rows) for (const name of [row.image_file, row.thumb_file, row.medium_file]) if (typeof name === "string" && /^[0-9a-f-]{36}\.webp$/i.test(name)) files.push({ root: path.join(MEMBER_UPLOAD_DIR, "discovery-v3"), name });
    }
    if (await hasTable("community_storage_files")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT file_name FROM community_storage_files WHERE owner_id = ?", [targetId]);
      for (const row of rows) if (typeof row.file_name === "string" && /^[0-9a-f-]{36}\.webp$/i.test(row.file_name)) files.push({ root: path.join(MEMBER_UPLOAD_DIR, "discovery-v3"), name: row.file_name });
    }
    if (typeof target.avatar_url === "string" && /^\/uploads\/[0-9a-f-]{36}\.webp$/i.test(target.avatar_url)) files.push({ root: MEMBER_UPLOAD_DIR, name: path.basename(target.avatar_url) });
    if (await hasTable("users")) {
      const [rows] = await connection.query<RowDataPacket[]>("SELECT profile_cover_file FROM users WHERE id = ?", [targetId]);
      const cover = rows[0]?.profile_cover_file;
      if (typeof cover === "string" && /^[0-9a-f-]{36}\.webp$/i.test(cover)) files.push({ root: MEMBER_PROFILE_COVER_DIR, name: cover });
    }
    if (await hasTable("message_attachments")) {
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT a.stored_file FROM message_attachments a JOIN messages m ON m.id = a.message_id WHERE m.sender_id = ?", [targetId]);
      for (const row of rows) if (typeof row.stored_file === "string" && /^[0-9a-f-]{36}\.[a-z0-9]{1,8}$/i.test(row.stored_file)) files.push({ root: MEMBER_CHAT_ATTACH_DIR, name: row.stored_file });
    }

    // Null audit/reviewer/handler references so historical audit rows survive.
    for (const [table, column] of [["activity_logs", "user_id"], ["blog_post_details", "reviewed_by"], ["blog_review_events", "actor_id"], ["community_posts", "reviewed_by"], ["community_reports", "handled_by"], ["reports", "handled_by"], ["community_comment_events", "actor_id"], ["community_review_events", "actor_id"]] as const) {
      await nul(table, column, `\`${column}\` = ?`, [targetId]);
    }

    // Explicitly remove dependent rows whose FK is RESTRICT or has no cascade.
    await del("community_reports", "reporter_id = ?", [targetId]);
    await del("community_comment_events", "comment_id IN (SELECT id FROM community_comments WHERE user_id = ?)", [targetId]);
    await del("community_reports", "comment_id IN (SELECT id FROM community_comments WHERE user_id = ?)", [targetId]);
    // Replies must be removed before their parent comments (depth is capped at 2).
    await del("community_comment_events", "comment_id IN (SELECT id FROM community_comments WHERE user_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?))", [targetId, targetId]);
    if (await hasTable("community_comments")) {
      // Preserve replies written by other members: detach them as new root
      // comments before removing the deleted member's parent comment.
      await connection.execute(
        "UPDATE community_comments child JOIN community_comments parent ON parent.id = child.parent_id SET child.parent_id = NULL, child.depth = 1 WHERE parent.user_id = ? AND child.post_id NOT IN (SELECT id FROM community_posts WHERE author_id = ?)",
        [targetId, targetId],
      );
    }
    await del("community_comments", "depth = 2 AND (user_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?))", [targetId, targetId]);
    await del("community_comments", "depth = 1 AND (user_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?))", [targetId, targetId]);
    await del("community_reports", "post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId]);
    await del("community_post_tags", "post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId]);
    await del("community_likes", "user_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId, targetId]);
    await del("community_saves", "user_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId, targetId]);
    await del("community_review_events", "post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId]);
    await del("community_media", "owner_id = ? OR post_id IN (SELECT id FROM community_posts WHERE author_id = ?)", [targetId, targetId]);
    await del("community_storage_files", "owner_id = ?", [targetId]);
    await del("community_upload_batches", "owner_id = ?", [targetId]);
    await del("community_posts", "author_id = ?", [targetId]);
    await del("community_rate_buckets", "user_id = ?", [targetId]);

    await del("post_tags", "post_id IN (SELECT id FROM posts WHERE author_id = ?)", [targetId]);
    await del("blog_post_details", "post_id IN (SELECT id FROM posts WHERE author_id = ?)", [targetId]);
    await del("blog_review_events", "post_id IN (SELECT id FROM posts WHERE author_id = ?)", [targetId]);
    await del("posts", "author_id = ?", [targetId]);
    await del("photo_likes", "user_id = ? OR photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId, targetId]);
    await del("saved_photos", "user_id = ? OR photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId, targetId]);
    await del("comments", "user_id = ? OR photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId, targetId]);
    await del("photo_tags", "photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId]);
    await del("album_photos", "photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId]);
    await del("collection_photos", "photo_id IN (SELECT id FROM photos WHERE uploader_id = ?)", [targetId]);
    await del("photos", "uploader_id = ?", [targetId]);
    await del("status_updates", "author_id = ?", [targetId]);
    await del("documents", "uploader_id = ?", [targetId]);

    // Remove all user-owned interaction/auth rows before the final user delete.
    await del("follows", "follower_id = ? OR followed_id = ?", [targetId, targetId]);
    await del("reports", "reporter_id = ?", [targetId]);
    await del("auth_oauth_flows", "user_id = ?", [targetId]);
    // Keep shared conversations and the other participant's messages intact;
    // deleting the member row is enough to revoke this user's access.
    await del("message_attachments", "message_id IN (SELECT id FROM messages WHERE sender_id = ?)", [targetId]);
    await del("messages", "sender_id = ?", [targetId]);
    await del("conversation_members", "user_id = ?", [targetId]);
    await del("password_reset_tokens", "user_id = ?", [targetId]);
    await del("auth_reauth_grants", "user_id = ?", [targetId]);
    if (sessionRegistryEnabled()) await revokeAllSessionsOnConnection(connection, targetId, "account_deleted");
    await del("user_identities", "user_id = ?", [targetId]);
    await del("user_virtual_ips", "user_id = ?", [targetId]);
    await del("cyber_virtual_ips", "user_id = ?", [targetId]);
    await del("notifications", "user_id = ?", [targetId]);
    await del("bookmarks", "user_id = ?", [targetId]);
    await del("collections", "user_id = ?", [targetId]);
    await del("auth_registration_sessions", "email = ?", [String(target.email)]);
    await del("users", "id = ? AND role = 'member'", [targetId]);
    await connection.commit();
    return { deletedRows, files: files.filter((f, i, a) => a.findIndex((x) => x.root === f.root && x.name === f.name) === i) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/** Best-effort cleanup after the DB commit; a failed unlink is safe to retry. */
export async function removeDeletedMemberFiles(files: MemberDeletionResult["files"]): Promise<void> {
  await Promise.all(files.map(async ({ root, name }) => {
    try { await unlink(path.join(root, name)); } catch (error: unknown) {
      if ((error as { code?: string })?.code !== "ENOENT") console.warn("member-file-cleanup-failed", { root: path.basename(root), name });
    }
  }));
}
