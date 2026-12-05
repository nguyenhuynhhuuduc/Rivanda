import type { RowDataPacket } from "mysql2";
import { pool } from "../db";
import { COVER_FILE, profileCoverReady } from "../profile";
import { displayName, type Role } from "../users";
import { UUID } from "./model";
import { communityPrivacySchemaReady } from "@/lib/community-privacy";

export const MEMBER_SEARCH_MAX_QUERY = 80;
export const MEMBER_SEARCH_DEFAULT_LIMIT = 8;
export const MEMBER_SEARCH_MAX_LIMIT = 20;

export type PublicMemberHit = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  role: Role;
  followersCount: number;
  profileUrl: string;
};

export type MemberSearchResult = {
  query: string;
  items: PublicMemberHit[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
};

export type NormalizedMemberQuery =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function normalizeMemberQuery(raw: unknown): NormalizedMemberQuery {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  if (typeof raw !== "string") return { ok: false, error: "Từ khóa tìm kiếm không hợp lệ." };
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (cleaned.length > MEMBER_SEARCH_MAX_QUERY) {
    return {
      ok: false,
      error: `Từ khóa tìm kiếm tối đa ${MEMBER_SEARCH_MAX_QUERY} ký tự.`,
    };
  }
  return { ok: true, value: cleaned };
}

export function normalizeMemberPage(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? "1"), 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(100, Math.floor(n));
}

export function normalizeMemberLimit(raw: unknown): number {
  const n =
    typeof raw === "number"
      ? raw
      : Number.parseInt(String(raw ?? MEMBER_SEARCH_DEFAULT_LIMIT), 10);
  if (!Number.isFinite(n) || n < 1) return MEMBER_SEARCH_DEFAULT_LIMIT;
  return Math.min(MEMBER_SEARCH_MAX_LIMIT, Math.floor(n));
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, (ch) => `\\${ch}`);
}

type MemberRow = RowDataPacket & {
  id: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  bio: string | null;
  role: Role;
  profile_cover_file?: string | null;
  followers_count: number;
};

const FULL_NAME_LF = "TRIM(CONCAT_WS(' ', NULLIF(u.last_name, ''), NULLIF(u.first_name, '')))";
const FULL_NAME_FL = "TRIM(CONCAT_WS(' ', NULLIF(u.first_name, ''), NULLIF(u.last_name, '')))";
const NORM_LF = `REPLACE(REPLACE(LOWER(${FULL_NAME_LF}), 'đ', 'd'), 'Đ', 'd')`;
const NORM_FL = `REPLACE(REPLACE(LOWER(${FULL_NAME_FL}), 'đ', 'd'), 'Đ', 'd')`;

/**
 * Tìm kiếm thành viên công khai từ bảng `users`.
 * - Chỉ trả về dữ liệu công khai (tuyệt đối không truy vấn email/mật khẩu/phiên).
 * - Ưu tiên khớp chính xác ID-User / CyberLab IP ID, tiếp theo tiền tố ID/IP, rồi tên (có dấu & không dấu).
 */
export async function searchPublicMembers(input: {
  q?: string | null;
  page?: number | string;
  limit?: number | string;
  viewerId?: string | null;
}): Promise<MemberSearchResult> {
  const parsed = normalizeMemberQuery(input.q ?? "");
  const page = normalizeMemberPage(input.page);
  const limit = normalizeMemberLimit(input.limit);

  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  const query = parsed.value;
  if (!query) {
    return { query: "", items: [], total: 0, page: 1, limit, hasMore: false };
  }

  const coverSupported = await profileCoverReady().catch(() => false);
  const viewerId = input.viewerId ? input.viewerId : null;
  const privacyReady = viewerId ? await communityPrivacySchemaReady() : false;

  const lowerQ = query.toLowerCase();
  const asciiQ = stripVietnameseDiacritics(query);
  const likeRaw = `%${escapeLike(query)}%`;
  const likeAscii = `%${escapeLike(asciiQ)}%`;
  const prefixRaw = `${escapeLike(query)}%`;
  const prefixAscii = `${escapeLike(asciiQ)}%`;
  const isUuid = UUID.test(query);
  const isIdFragment = /^[a-f0-9-]{4,36}$/i.test(query);
  const idPrefix = `${escapeLike(lowerQ)}%`;

  const whereParts = [
    "LOWER(u.id) = ?",
    `${FULL_NAME_LF} LIKE ?`,
    `${FULL_NAME_FL} LIKE ?`,
    `${NORM_LF} LIKE ?`,
    `${NORM_FL} LIKE ?`,
  ];
  const whereParams: unknown[] = [lowerQ, likeRaw, likeRaw, likeAscii, likeAscii];

  if (isIdFragment && !isUuid) {
    whereParts.push("LOWER(u.id) LIKE ?");
    whereParams.push(idPrefix);
  }
  const whereSql = `u.is_active = 1 AND (${whereParts.join(" OR ")})`;
  const blockedSql = privacyReady ? " AND NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?))" : "";
  const blockedParams = privacyReady ? [viewerId, viewerId] : [];
  const coverCol = coverSupported ? ", u.profile_cover_file" : "";
  const offset = (page - 1) * limit;

  const [[countRow]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}${blockedSql}`,
    [...whereParams, ...blockedParams]
  );
  const total = Number(countRow?.total ?? 0);
  if (total === 0) {
    return { query, items: [], total: 0, page, limit, hasMore: false };
  }

  const rankBranches: string[] = [];
  const rankParams: unknown[] = [];

  rankBranches.push("WHEN LOWER(u.id) = ? THEN 0");
  rankParams.push(lowerQ);

  if (isIdFragment) {
    rankBranches.push("WHEN LOWER(u.id) LIKE ? THEN 1");
    rankParams.push(idPrefix);
  }
  rankBranches.push(`WHEN LOWER(${FULL_NAME_LF}) = ? OR ${NORM_LF} = ? THEN 2`);
  rankParams.push(lowerQ, asciiQ);

  rankBranches.push(
    `WHEN ${FULL_NAME_LF} LIKE ? OR ${NORM_LF} LIKE ? OR ${FULL_NAME_FL} LIKE ? OR ${NORM_FL} LIKE ? THEN 3`
  );
  rankParams.push(prefixRaw, prefixAscii, prefixRaw, prefixAscii);

  const rankCase = `CASE ${rankBranches.join(" ")} ELSE 4 END`;

  const [rows] = await pool.query<MemberRow[]>(
    `SELECT u.id, u.first_name, u.last_name, u.avatar_url, u.bio, u.role${coverCol},
            (SELECT COUNT(*) FROM follows f WHERE f.followed_id = u.id) AS followers_count,
            ${rankCase} AS match_rank
       FROM users u
      WHERE ${whereSql}${blockedSql}
      ORDER BY match_rank ASC, followers_count DESC, u.created_at DESC, u.id ASC
      LIMIT ? OFFSET ?`,
    [...rankParams, ...whereParams, ...blockedParams, limit, offset]
  );

  const items: PublicMemberHit[] = rows.map((r) => {
    const coverFile =
      coverSupported &&
      typeof r.profile_cover_file === "string" &&
      COVER_FILE.test(r.profile_cover_file)
        ? r.profile_cover_file
        : null;
    return {
      id: r.id,
      displayName:
        displayName({ firstName: r.first_name, lastName: r.last_name }) || "Thành viên",
      avatarUrl: r.avatar_url ?? null,
      coverUrl: coverFile ? `/api/profile/${r.id}/cover` : null,
      bio: r.bio ?? null,
      role: r.role,
      followersCount: Number(r.followers_count ?? 0),
      profileUrl: `/profile/${r.id}`,
    };
  });

  return {
    query,
    items,
    total,
    page,
    limit,
    hasMore: offset + items.length < total,
  };
}
