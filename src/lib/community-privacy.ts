import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { pool } from "@/lib/db";
import { idOf } from "@/lib/discovery-community/model";

export type CommunityPrivacy = {
  profileVisibility: "public" | "members" | "private";
  allowFollow: boolean;
  allowMessages: "mutual" | "followers" | "nobody";
  showOnline: boolean;
  strangerChatOptIn: boolean;
  ageVerifiedAt: Date | null;
  strangerTermsVersion: string | null;
};

export class PrivacyError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

export async function communityPrivacySchemaReady(): Promise<boolean> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME IN ('community_privacy_settings','community_blocks','community_chat_rate_limits')`,
    );
    return rows.length === 3;
  } catch {
    return false;
  }
}

export async function strangerChatSchemaReady(): Promise<boolean> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME FROM information_schema.TABLES
       WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('stranger_chat_sessions','stranger_chat_participants','stranger_chat_messages','stranger_chat_reports')`,
    );
    return rows.length === 4;
  } catch { return false; }
}

const DEFAULT_PRIVACY: CommunityPrivacy = {
  profileVisibility: "public",
  allowFollow: true,
  allowMessages: "mutual",
  showOnline: true,
  strangerChatOptIn: false,
  ageVerifiedAt: null,
  strangerTermsVersion: null,
};

export async function getCommunityPrivacy(userId: string): Promise<CommunityPrivacy> {
  const id = idOf(userId);
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT profile_visibility, allow_follow, allow_messages, show_online,
              stranger_chat_opt_in, age_verified_at, stranger_terms_version
         FROM community_privacy_settings WHERE user_id = ? LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row) return DEFAULT_PRIVACY;
    return {
      profileVisibility: row.profile_visibility,
      allowFollow: Number(row.allow_follow) === 1,
      allowMessages: row.allow_messages,
      showOnline: Number(row.show_online) === 1,
      strangerChatOptIn: Number(row.stranger_chat_opt_in) === 1,
      ageVerifiedAt: row.age_verified_at ? new Date(row.age_verified_at) : null,
      strangerTermsVersion: row.stranger_terms_version ?? null,
    };
  } catch {
    // Before migration 014, retain the existing public/follow rules.
    return DEFAULT_PRIVACY;
  }
}

export async function isBlockedEither(userA: string, userB: string): Promise<boolean> {
  const a = idOf(userA);
  const b = idOf(userB);
  if (a.toLowerCase() === b.toLowerCase()) return false;
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM community_blocks
        WHERE (blocker_id = ? AND blocked_id = ?)
           OR (blocker_id = ? AND blocked_id = ?)
        LIMIT 1`,
      [a, b, b, a],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

export async function assertInteractionAllowed(userA: string, userB: string): Promise<void> {
  if (await isBlockedEither(userA, userB)) {
    throw new PrivacyError("Tương tác này không khả dụng do cài đặt riêng tư.", 403);
  }
}

export async function canViewProfile(
  ownerId: string,
  viewer: { id: string; role?: string } | null,
): Promise<boolean> {
  const owner = idOf(ownerId);
  if (viewer?.id && viewer.id.toLowerCase() === owner.toLowerCase()) return true;
  if (viewer?.role === "admin") return true;
  if (viewer?.id && (await isBlockedEither(viewer.id, owner))) return false;
  const privacy = await getCommunityPrivacy(owner);
  if (privacy.profileVisibility === "private") return false;
  if (privacy.profileVisibility === "members" && !viewer?.id) return false;
  return true;
}

export async function canMessage(viewerId: string, peerId: string): Promise<boolean> {
  await assertInteractionAllowed(viewerId, peerId);
  const settings = await getCommunityPrivacy(peerId);
  if (settings.allowMessages === "nobody") return false;
  if (settings.allowMessages === "followers") {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM follows WHERE follower_id = ? AND followed_id = ? LIMIT 1",
      [viewerId, peerId],
    );
    return rows.length > 0;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM follows f1 JOIN follows f2
       ON f2.follower_id = f1.followed_id AND f2.followed_id = f1.follower_id
      WHERE f1.follower_id = ? AND f1.followed_id = ? LIMIT 1`,
    [viewerId, peerId],
  );
  return rows.length > 0;
}

export async function setBlock(blockerId: string, blockedId: string, blocked: boolean): Promise<void> {
  const blocker = idOf(blockerId);
  const target = idOf(blockedId);
  if (blocker.toLowerCase() === target.toLowerCase()) throw new PrivacyError("Không thể chặn chính mình.", 400);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (blocked) {
      await conn.query<ResultSetHeader>(
        "INSERT IGNORE INTO community_blocks (blocker_id, blocked_id) VALUES (?, ?)",
        [blocker, target],
      );
      // A block always overrides the existing friendship/follow relationship.
      await conn.query("DELETE FROM follows WHERE (follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?)", [blocker, target, target, blocker]);
    } else {
      await conn.query("DELETE FROM community_blocks WHERE blocker_id = ? AND blocked_id = ?", [blocker, target]);
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function isBlockedBy(blockerId: string, blockedId: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM community_blocks WHERE blocker_id = ? AND blocked_id = ? LIMIT 1",
    [idOf(blockerId), idOf(blockedId)],
  );
  return rows.length > 0;
}

export async function reserveChatRate(userId: string, actionKind: string, limit: number, windowSeconds = 60): Promise<boolean> {
  const user = idOf(userId);
  const action = actionKind.slice(0, 40);
  await pool.query(
    `INSERT INTO community_chat_rate_limits (user_id, action_kind, window_start, hits)
     VALUES (?, ?, FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(6)) / ?) * ?), 1)
     ON DUPLICATE KEY UPDATE hits = hits + 1, updated_at = CURRENT_TIMESTAMP(6)`,
    [user, action, windowSeconds, windowSeconds],
  );
  const [[row]] = await pool.query<RowDataPacket[]>(
    `SELECT hits FROM community_chat_rate_limits
      WHERE user_id = ? AND action_kind = ?
        AND window_start = FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(6)) / ?) * ?)
      LIMIT 1`,
    [user, action, windowSeconds, windowSeconds],
  );
  return Number(row?.hits ?? limit + 1) <= limit;
}
