import { randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import { idOf } from "@/lib/discovery-community/model";
import { getPresenceStatus } from "@/lib/discovery-community/presence";
import { markChatNotificationRead } from "@/lib/notifications";
import { displayName, isDuplicateError } from "@/lib/users";
import { hasActiveStream, type ChatAttachmentDTO, type ChatMessageDTO } from "./realtime";
import { assertInteractionAllowed, canMessage, communityPrivacySchemaReady, getCommunityPrivacy, reserveChatRate } from "@/lib/community-privacy";

export const MAX_MESSAGE_BODY = 4000;
export const CLIENT_MSG_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export class ChatError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ConversationPeer = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  profileUrl: string;
  online: boolean;
  lastSeenAt: string | null;
};

export type ConversationSummary = {
  id: string;
  peer: ConversationPeer;
  canSend: boolean; // true khi vẫn đang follow hai chiều
  unreadCount: number;
  lastMessage: {
    id: string;
    senderId: string;
    body: string;
    hasAttachment: boolean;
    createdAt: string;
  } | null;
  updatedAt: string;
};

export async function chatSchemaReady(): Promise<boolean> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME t
         FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME IN ('conversations', 'conversation_members', 'messages', 'message_attachments')`,
    );
    return rows.length === 4;
  } catch {
    return false;
  }
}

export async function messengerEnhancementsReady(): Promise<boolean> {
  try {
    const [tables] = await pool.query<RowDataPacket[]>(`SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('conversation_hidden','message_requests')`);
    const [columns] = await pool.query<RowDataPacket[]>(`SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='messages' AND COLUMN_NAME='reply_to_message_id'`);
    return tables.length === 2 && columns.length === 1;
  } catch { return false; }
}

export function directKeyFor(a: string, b: string): string {
  const [first, second] = [idOf(a).toLowerCase(), idOf(b).toLowerCase()].sort();
  return `${first}:${second}`;
}

export async function isMutualFollow(userA: string, userB: string): Promise<boolean> {
  const a = idOf(userA);
  const b = idOf(userB);
  if (a.toLowerCase() === b.toLowerCase()) return false;
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 1
       FROM follows f1
       JOIN follows f2
         ON f2.follower_id = f1.followed_id
        AND f2.followed_id = f1.follower_id
       JOIN users u1 ON u1.id = f1.follower_id AND u1.is_active = 1
       JOIN users u2 ON u2.id = f1.followed_id AND u2.is_active = 1
      WHERE f1.follower_id = ? AND f1.followed_id = ?
      LIMIT 1`,
    [a, b],
  );
  return rows.length > 0;
}

export async function getConversationPeerId(
  viewerId: string,
  conversationId: string,
): Promise<{ peerId: string; isMember: boolean }> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT user_id FROM conversation_members WHERE conversation_id = ?`,
    [convId],
  );
  const memberIds = rows.map((r) => String(r.user_id));
  const isMember = memberIds.some((id) => id.toLowerCase() === viewer.toLowerCase());
  if (!isMember) return { peerId: "", isMember: false };
  const peerId = memberIds.find((id) => id.toLowerCase() !== viewer.toLowerCase()) ?? "";
  return { peerId, isMember: true };
}

export async function getOrCreateDirectConversation(
  viewerId: string,
  peerUserId: string,
): Promise<ConversationSummary> {
  const viewer = idOf(viewerId);
  const peer = idOf(peerUserId);
  if (viewer.toLowerCase() === peer.toLowerCase()) {
    throw new ChatError("Không thể tạo cuộc trò chuyện với chính mình.", 400);
  }

  await assertInteractionAllowed(viewer, peer);
  const [accepted] = (await messengerEnhancementsReady())
    ? await pool.query<RowDataPacket[]>(`SELECT id FROM message_requests WHERE status='accepted' AND ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) LIMIT 1`, [viewer, peer, peer, viewer])
    : [[] as RowDataPacket[]];
  const allowedByPrivacy = await canMessage(viewer, peer);
  if (!allowedByPrivacy && accepted.length === 0) {
    throw new ChatError("Tài khoản này không nhận tin nhắn theo cài đặt riêng tư.", 403);
  }

  const key = directKeyFor(viewer, peer);
  const conn = await pool.getConnection();
  let conversationId = "";
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM conversations WHERE direct_key = ? LIMIT 1 FOR UPDATE",
      [key],
    );
    if (existing[0]?.id) {
      conversationId = String(existing[0].id);
    } else {
      conversationId = randomUUID();
      await conn.query(
        "INSERT INTO conversations (id, type, direct_key) VALUES (?, 'direct', ?)",
        [conversationId, key],
      );
    }
    await conn.query(
      "INSERT IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)",
      [conversationId, viewer, conversationId, peer],
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (isDuplicateError(err)) {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT id FROM conversations WHERE direct_key = ? LIMIT 1",
        [key],
      );
      if (rows[0]?.id) conversationId = String(rows[0].id);
      else throw err;
    } else {
      throw err;
    }
  } finally {
    conn.release();
  }

  const summary = await getConversationSummaryForUser(viewer, conversationId);
  if (!summary) throw new ChatError("Không tải được cuộc trò chuyện.", 404);
  return summary;
}

type ConvRow = RowDataPacket & {
  id: string;
  unread_count: number;
  updated_at: Date;
  last_message_at: Date | null;
  peer_id: string;
  peer_first_name: string;
  peer_last_name: string;
  peer_avatar_url: string | null;
  last_msg_id: string | null;
  last_msg_sender_id: string | null;
  last_msg_body: string | null;
  last_msg_created_at: Date | null;
  last_msg_attach_count: number;
  is_mutual: number;
};

function mapConversationRow(r: ConvRow): ConversationSummary {
  const status = getPresenceStatus(r.peer_id);
  return {
    id: r.id,
    peer: {
      id: r.peer_id,
      displayName:
        displayName({ firstName: r.peer_first_name, lastName: r.peer_last_name }) || "Thành viên",
      avatarUrl: r.peer_avatar_url ?? null,
      profileUrl: `/profile/${r.peer_id}`,
      online: status.online,
      lastSeenAt: status.lastSeenAt ? new Date(status.lastSeenAt).toISOString() : null,
    },
    canSend: Number(r.is_mutual) === 1,
    unreadCount: Number(r.unread_count ?? 0),
    lastMessage: r.last_msg_id
      ? {
          id: r.last_msg_id,
          senderId: String(r.last_msg_sender_id ?? ""),
          body: String(r.last_msg_body ?? ""),
          hasAttachment: Number(r.last_msg_attach_count ?? 0) > 0,
          createdAt: new Date(r.last_msg_created_at ?? r.updated_at).toISOString(),
        }
      : null,
    updatedAt: new Date(r.last_message_at ?? r.updated_at).toISOString(),
  };
}

const CONV_SELECT_BASE = `
  SELECT c.id,
         me.unread_count,
         c.updated_at,
         c.last_message_at,
         u.id AS peer_id,
         u.first_name AS peer_first_name,
         u.last_name AS peer_last_name,
         u.avatar_url AS peer_avatar_url,
         lm.id AS last_msg_id,
         lm.sender_id AS last_msg_sender_id,
         lm.body AS last_msg_body,
         lm.created_at AS last_msg_created_at,
         (SELECT COUNT(*) FROM message_attachments ma WHERE ma.message_id = lm.id) AS last_msg_attach_count,
         (CASE WHEN EXISTS(SELECT 1 FROM follows f1 WHERE f1.follower_id = me.user_id AND f1.followed_id = u.id)
                AND EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = u.id AND f2.followed_id = me.user_id)
                AND u.is_active = 1
          THEN 1 ELSE 0 END) AS is_mutual
    FROM conversation_members me
    JOIN conversations c ON c.id = me.conversation_id
    JOIN conversation_members other ON other.conversation_id = c.id AND other.user_id <> me.user_id
    JOIN users u ON u.id = other.user_id
    LEFT JOIN messages lm ON lm.id = c.last_message_id AND lm.deleted_at IS NULL
`;

function conversationSelect(includeHidden: boolean): string {
  let query = includeHidden ? CONV_SELECT_BASE.replace("    LEFT JOIN messages", "    LEFT JOIN conversation_hidden hidden ON hidden.conversation_id = c.id AND hidden.user_id = me.user_id\n    LEFT JOIN messages") : CONV_SELECT_BASE;
  // An accepted message request grants both participants a normal conversation,
  // even when they do not follow each other yet. Keep the legacy query valid on
  // pre-016 databases by adding this clause only after the enhancement schema is ready.
  if (includeHidden) {
    query = query.replace(
      "AND u.is_active = 1\n          THEN 1 ELSE 0 END) AS is_mutual",
      "AND u.is_active = 1\n                OR EXISTS (SELECT 1 FROM message_requests mr WHERE mr.status='accepted' AND ((mr.sender_id=me.user_id AND mr.recipient_id=u.id) OR (mr.sender_id=u.id AND mr.recipient_id=me.user_id)))\n          THEN 1 ELSE 0 END) AS is_mutual",
    );
  }
  return query;
}

export async function listUserConversations(viewerId: string): Promise<ConversationSummary[]> {
  const viewer = idOf(viewerId);
  const enhanced = await messengerEnhancementsReady();
  const [rows] = await pool.query<ConvRow[]>(
    `${conversationSelect(enhanced)}
      WHERE me.user_id = ? ${enhanced ? "AND hidden.user_id IS NULL" : ""}
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id DESC
      LIMIT 100`,
    [viewer],
  );
  return rows.map(mapConversationRow);
}

export async function getConversationSummaryForUser(
  viewerId: string,
  conversationId: string,
): Promise<ConversationSummary | null> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const enhanced = await messengerEnhancementsReady();
  const [rows] = await pool.query<ConvRow[]>(
    `${conversationSelect(enhanced)}
      WHERE me.user_id = ? AND c.id = ? ${enhanced ? "AND hidden.user_id IS NULL" : ""}
      LIMIT 1`,
    [viewer, convId],
  );
  return rows[0] ? mapConversationRow(rows[0]) : null;
}

export async function totalUnreadMessages(viewerId: string): Promise<number> {
  try {
    const viewer = idOf(viewerId);
    const [[row]] = await pool.query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(unread_count), 0) AS total FROM conversation_members WHERE user_id = ?",
      [viewer],
    );
    return Number(row?.total ?? 0);
  } catch {
    return 0;
  }
}

type MsgRow = RowDataPacket & {
  id: string;
  conversation_id: string;
  sender_id: string;
  client_msg_id: string | null;
  body: string;
  delivered_at: Date | null;
  read_at: Date | null;
  created_at: Date;
  time_key: string;
  reply_to_message_id?: string | null;
};

type AttachRow = RowDataPacket & {
  id: string;
  message_id: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
};

async function hydrateMessages(rows: MsgRow[]): Promise<ChatMessageDTO[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [attRows] = await pool.query<AttachRow[]>(
    `SELECT id, message_id, mime_type, file_size, width, height
       FROM message_attachments
      WHERE message_id IN (?)
      ORDER BY created_at ASC`,
    [ids],
  );
  const byMsg = new Map<string, ChatAttachmentDTO[]>();
  for (const a of attRows) {
    const list = byMsg.get(a.message_id) ?? [];
    list.push({
      id: a.id,
      url: `/api/messages/attachments/${a.id}`,
      mimeType: a.mime_type,
      fileSize: Number(a.file_size),
      width: a.width !== null ? Number(a.width) : null,
      height: a.height !== null ? Number(a.height) : null,
    });
    byMsg.set(a.message_id, list);
  }

  const replyIds = rows.map((r) => r.reply_to_message_id).filter((id): id is string => Boolean(id));
  const replyMap = new Map<string, { senderId: string; senderName: string; body: string | null; deleted: boolean }>();
  if (replyIds.length) {
    const [replyRows] = await pool.query<RowDataPacket[]>(
      `SELECT rm.id, rm.sender_id, rm.body, rm.deleted_at, u.first_name, u.last_name
         FROM messages rm JOIN users u ON u.id = rm.sender_id WHERE rm.id IN (?)`,
      [replyIds],
    );
    for (const reply of replyRows) {
      replyMap.set(String(reply.id), {
        senderId: String(reply.sender_id),
        senderName: displayName({ firstName: reply.first_name, lastName: reply.last_name }) || "Thành viên",
        body: reply.deleted_at ? null : String(reply.body ?? ""),
        deleted: Boolean(reply.deleted_at),
      });
    }
  }

  return rows.map((r) => ({
    id: r.id,
    conversationId: r.conversation_id,
    senderId: r.sender_id,
    clientMsgId: r.client_msg_id ?? null,
    body: r.body,
    attachments: byMsg.get(r.id) ?? [],
    deliveredAt: r.delivered_at ? new Date(r.delivered_at).toISOString() : null,
    readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
    replyTo: r.reply_to_message_id ? { id: r.reply_to_message_id, ...(replyMap.get(r.reply_to_message_id) ?? { senderId: '', senderName: 'Thành viên', body: null, deleted: true }) } : null,
  }));
}

export async function listConversationMessages(
  viewerId: string,
  conversationId: string,
  options?: { before?: string | null; limit?: number },
): Promise<{ messages: ChatMessageDTO[]; nextBefore: string | null; hasMore: boolean }> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const { isMember } = await getConversationPeerId(viewer, convId);
  if (!isMember) {
    throw new ChatError("Bạn không có quyền truy cập cuộc trò chuyện này.", 403);
  }
  const { peerId } = await getConversationPeerId(viewer, convId);
  if (peerId) await assertInteractionAllowed(viewer, peerId);

  const limit = Math.max(10, Math.min(50, Math.trunc(Number(options?.limit) || 30)));
  let beforeTime: string | null = null;
  let beforeId: string | null = null;
  if (options?.before) {
    const sep = options.before.indexOf("|");
    if (sep > 0) {
      const t = options.before.slice(0, sep);
      const id = options.before.slice(sep + 1);
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(t) && /^[a-f0-9-]{36}$/i.test(id)) {
        beforeTime = t;
        beforeId = id;
      }
    }
  }

  const enhanced = await messengerEnhancementsReady();
  const [rows] = await pool.query<MsgRow[]>(
    `SELECT id, conversation_id, sender_id, client_msg_id, body ${enhanced ? ", reply_to_message_id" : ""}, delivered_at, read_at, created_at,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s.%f') AS time_key
       FROM messages
      WHERE conversation_id = ?
        AND deleted_at IS NULL
        ${beforeTime && beforeId ? "AND (created_at < ? OR (created_at = ? AND id < ?))" : ""}
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
    [convId, ...(beforeTime && beforeId ? [beforeTime, beforeTime, beforeId] : []), limit + 1],
  );

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const oldest = page.at(-1);
  const chronological = [...page].reverse();
  const messages = await hydrateMessages(chronological);

  return {
    messages,
    hasMore,
    nextBefore: hasMore && oldest ? `${oldest.time_key}|${oldest.id}` : null,
  };
}

export async function sendDirectMessage(
  viewerId: string,
  conversationId: string,
  input: {
    body: string;
    clientMsgId?: string | null;
    attachment?: {
      storedFile: string;
      mimeType: string;
      fileSize: number;
      width: number | null;
      height: number | null;
    } | null;
    replyToMessageId?: string | null;
  },
): Promise<{ message: ChatMessageDTO; peerId: string; deduplicated: boolean }> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const enhanced = await messengerEnhancementsReady();
  const { isMember, peerId } = await getConversationPeerId(viewer, convId);
  if (!isMember || !peerId) {
    throw new ChatError("Bạn không có quyền gửi tin nhắn vào cuộc trò chuyện này.", 403);
  }

  await assertInteractionAllowed(viewer, peerId);
  const [acceptedRequest] = enhanced
    ? await pool.query<RowDataPacket[]>(`SELECT id FROM message_requests WHERE status='accepted' AND ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) LIMIT 1`, [viewer, peerId, peerId, viewer])
    : [[] as RowDataPacket[]];
  if (!(await canMessage(viewer, peerId)) && acceptedRequest.length === 0) throw new ChatError("Tin nhắn bị chặn bởi cài đặt riêng tư.", 403);
  if (await communityPrivacySchemaReady()) {
    if (!(await reserveChatRate(viewer, "message_send", 30, 60))) {
      throw new ChatError("Bạn gửi tin nhắn quá nhanh. Hãy thử lại sau.", 429);
    }
  }

  // Tin nhắn trực tiếp cần mutual follow hoặc một message request đã được chấp nhận.
  const mutual = await isMutualFollow(viewer, peerId);
  if (!mutual && acceptedRequest.length === 0) {
    throw new ChatError(
      "Chỉ có thể gửi tin nhắn khi hai tài khoản đang follow nhau hai chiều.",
      403,
    );
  }

  const cleanBody = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  if (cleanBody.length > MAX_MESSAGE_BODY) {
    throw new ChatError(`Tin nhắn tối đa ${MAX_MESSAGE_BODY} ký tự.`, 400);
  }
  if (!cleanBody && !input.attachment) {
    throw new ChatError("Vui lòng nhập nội dung hoặc chọn ảnh để gửi.", 400);
  }

  const clientMsgId =
    input.clientMsgId && CLIENT_MSG_ID_RE.test(input.clientMsgId) ? input.clientMsgId : null;

  const conn = await pool.getConnection();
  const msgId = randomUUID();
  const attachId = input.attachment ? randomUUID() : null;
  const peerOnlineStream = hasActiveStream(peerId);

  try {
    await conn.beginTransaction();

    const replyId = enhanced && input.replyToMessageId && /^[a-f0-9-]{36}$/i.test(input.replyToMessageId) ? input.replyToMessageId : null;
    if (replyId) {
      const [replyRows] = await conn.query<RowDataPacket[]>(`SELECT id FROM messages WHERE id=? AND conversation_id=? LIMIT 1`, [replyId, convId]);
      if (!replyRows.length) throw new ChatError("Tin nhắn được trích dẫn không thuộc cuộc trò chuyện này.", 400);
    }

    if (clientMsgId) {
      const [dup] = await conn.query<MsgRow[]>(
        `SELECT id, conversation_id, sender_id, client_msg_id, body ${enhanced ? ", reply_to_message_id" : ""}, delivered_at, read_at, created_at,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s.%f') AS time_key
           FROM messages
          WHERE conversation_id = ? AND sender_id = ? AND client_msg_id = ?
          LIMIT 1`,
        [convId, viewer, clientMsgId],
      );
      if (dup[0]) {
        await conn.commit();
        const hydrated = await hydrateMessages([dup[0]]);
        return { message: hydrated[0], peerId, deduplicated: true };
      }
    }

    await conn.query(
      `INSERT INTO messages (id, conversation_id, sender_id, client_msg_id, body ${enhanced ? ", reply_to_message_id" : ""}, delivered_at)
       VALUES (?, ?, ?, ?, ? ${enhanced ? ", ?" : ""}, ${peerOnlineStream ? "NOW(6)" : "NULL"})`,
      enhanced ? [msgId, convId, viewer, clientMsgId, cleanBody, replyId] : [msgId, convId, viewer, clientMsgId, cleanBody],
    );

    if (input.attachment && attachId) {
      await conn.query(
        `INSERT INTO message_attachments (id, message_id, stored_file, mime_type, file_size, width, height)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          attachId,
          msgId,
          input.attachment.storedFile,
          input.attachment.mimeType,
          input.attachment.fileSize,
          input.attachment.width,
          input.attachment.height,
        ],
      );
    }

    await conn.query(
      `UPDATE conversations
          SET last_message_id = ?, last_message_at = NOW(6), updated_at = NOW(6)
        WHERE id = ?`,
      [msgId, convId],
    );

    if (await messengerEnhancementsReady()) {
      await conn.query(`DELETE FROM conversation_hidden WHERE conversation_id=? AND user_id IN (?,?)`, [convId, viewer, peerId]);
    }

    await conn.query(
      `UPDATE conversation_members
          SET unread_count = unread_count + 1
        WHERE conversation_id = ? AND user_id = ?`,
      [convId, peerId],
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (clientMsgId && isDuplicateError(err)) {
      const [dup] = await pool.query<MsgRow[]>(
        `SELECT id, conversation_id, sender_id, client_msg_id, body ${enhanced ? ", reply_to_message_id" : ""}, delivered_at, read_at, created_at,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s.%f') AS time_key
           FROM messages
          WHERE conversation_id = ? AND sender_id = ? AND client_msg_id = ?
          LIMIT 1`,
        [convId, viewer, clientMsgId],
      );
      if (dup[0]) {
        const hydrated = await hydrateMessages([dup[0]]);
        return { message: hydrated[0], peerId, deduplicated: true };
      }
    }
    throw err;
  } finally {
    conn.release();
  }

  const [rows] = await pool.query<MsgRow[]>(
    `SELECT id, conversation_id, sender_id, client_msg_id, body ${enhanced ? ", reply_to_message_id" : ""}, delivered_at, read_at, created_at,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s.%f') AS time_key
       FROM messages
      WHERE id = ? LIMIT 1`,
    [msgId],
  );
  const hydrated = await hydrateMessages(rows);
  return { message: hydrated[0], peerId, deduplicated: false };
}

export async function markConversationDelivered(
  viewerId: string,
  conversationId: string,
): Promise<{ peerId: string; messageIds: string[]; deliveredAt: string } | null> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const { isMember, peerId } = await getConversationPeerId(viewer, convId);
  if (!isMember || !peerId) {
    throw new ChatError("Bạn không có quyền truy cập cuộc trò chuyện này.", 403);
  }
  await assertInteractionAllowed(viewer, peerId);

  const [pending] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM messages
      WHERE conversation_id = ? AND sender_id <> ? AND delivered_at IS NULL AND deleted_at IS NULL`,
    [convId, viewer],
  );
  if (!pending.length) return null;

  const ids = pending.map((r) => String(r.id));
  await pool.query<ResultSetHeader>(
    `UPDATE messages SET delivered_at = NOW(6)
      WHERE id IN (?) AND delivered_at IS NULL`,
    [ids],
  );
  return { peerId, messageIds: ids, deliveredAt: new Date().toISOString() };
}

export async function markConversationRead(
  viewerId: string,
  conversationId: string,
): Promise<{ peerId: string; lastReadMessageId: string | null; readAt: string; updatedCount: number; clearedUnread: boolean }> {
  const viewer = idOf(viewerId);
  const convId = idOf(conversationId);
  const { isMember, peerId } = await getConversationPeerId(viewer, convId);
  if (!isMember || !peerId) {
    throw new ChatError("Bạn không có quyền truy cập cuộc trò chuyện này.", 403);
  }
  await assertInteractionAllowed(viewer, peerId);

  const conn = await pool.getConnection();
  let lastReadMessageId: string | null = null;
  let updatedCount = 0;
  let clearedUnread = false;
  try {
    await conn.beginTransaction();
    const [latest] = await conn.query<RowDataPacket[]>(
      `SELECT id FROM messages
        WHERE conversation_id = ? AND deleted_at IS NULL
        ORDER BY created_at DESC, id DESC
        LIMIT 1`,
      [convId],
    );
    lastReadMessageId = latest[0]?.id ? String(latest[0].id) : null;

    const [res] = await conn.query<ResultSetHeader>(
      `UPDATE messages
          SET read_at = NOW(6),
              delivered_at = COALESCE(delivered_at, NOW(6))
        WHERE conversation_id = ?
          AND sender_id <> ?
          AND read_at IS NULL
          AND deleted_at IS NULL`,
      [convId, viewer],
    );
    updatedCount = res.affectedRows;

    const [memberRes] = await conn.query<ResultSetHeader>(
      `UPDATE conversation_members
          SET unread_count = 0,
              last_read_message_id = COALESCE(?, last_read_message_id),
              last_read_at = NOW(6)
        WHERE conversation_id = ? AND user_id = ? AND unread_count > 0`,
      [lastReadMessageId, convId, viewer],
    );
    clearedUnread = memberRes.affectedRows > 0;
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  if (updatedCount > 0 || clearedUnread) {
    await markChatNotificationRead(viewer, convId);
  }

  return {
    peerId,
    lastReadMessageId,
    readAt: new Date().toISOString(),
    updatedCount,
    clearedUnread,
  };
}

export async function getAttachmentForMember(
  viewerId: string,
  attachmentId: string,
): Promise<{ storedFile: string; mimeType: string } | null> {
  const viewer = idOf(viewerId);
  const attId = idOf(attachmentId);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ma.stored_file, ma.mime_type
       FROM message_attachments ma
       JOIN messages m ON m.id = ma.message_id AND m.deleted_at IS NULL
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = ?
      WHERE ma.id = ?
      LIMIT 1`,
    [viewer, attId],
  );
  if (!rows[0]) return null;
  return {
    storedFile: String(rows[0].stored_file),
    mimeType: String(rows[0].mime_type),
  };
}

export async function retractOwnMessage(viewerId: string, messageId: string): Promise<boolean> {
  const viewer = idOf(viewerId);
  const id = idOf(messageId);
  const [result] = await pool.query<ResultSetHeader>(
    "UPDATE messages SET deleted_at = CURRENT_TIMESTAMP(6) WHERE id = ? AND sender_id = ? AND deleted_at IS NULL",
    [id, viewer],
  );
  return result.affectedRows > 0;
}

export async function reportMessage(viewerId: string, messageId: string, reason: string): Promise<boolean> {
  const viewer = idOf(viewerId);
  const id = idOf(messageId);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT m.id, cm.user_id AS member_id
       FROM messages m JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
      WHERE m.id = ? AND cm.user_id = ? LIMIT 1`,
    [id, viewer],
  );
  if (!rows.length) throw new ChatError("Bạn không có quyền báo cáo tin nhắn này.", 403);
  const [existing] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM community_message_reports WHERE message_id = ? AND reporter_id = ? LIMIT 1", [id, viewer],
  );
  if (existing.length) return false;
  await pool.query(
    "INSERT INTO community_message_reports (id,message_id,reporter_id,reason) VALUES (?,?,?,?)",
    [randomUUID(), id, viewer, reason.slice(0, 120)],
  );
  return true;
}

export type MessageRequestSummary = {
  id: string;
  sender: { id: string; displayName: string; avatarUrl: string | null; profileUrl: string };
  createdAt: string;
  status: "pending" | "accepted" | "declined" | "blocked";
};

function mapRequest(row: RowDataPacket): MessageRequestSummary {
  return {
    id: String(row.id),
    sender: {
      id: String(row.sender_id),
      displayName: displayName({ firstName: row.first_name, lastName: row.last_name }) || "Thành viên",
      avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
      profileUrl: `/profile/${row.sender_id}`,
    },
    createdAt: new Date(row.created_at).toISOString(),
    status: row.status,
  };
}

export async function listMessageRequests(viewerId: string): Promise<MessageRequestSummary[]> {
  const viewer = idOf(viewerId);
  const [rows] = await pool.query<RowDataPacket[]>(`SELECT r.id,r.sender_id,r.status,r.created_at,u.first_name,u.last_name,u.avatar_url FROM message_requests r JOIN users u ON u.id=r.sender_id WHERE r.recipient_id=? AND r.status='pending' AND u.is_active=1 ORDER BY r.created_at DESC LIMIT 50`, [viewer]);
  return rows.map(mapRequest);
}

export async function sendMessageRequest(senderId: string, recipientId: string): Promise<MessageRequestSummary> {
  const sender = idOf(senderId), recipient = idOf(recipientId);
  if (sender.toLowerCase() === recipient.toLowerCase()) throw new ChatError("Không thể gửi yêu cầu cho chính mình.", 400);
  await assertInteractionAllowed(sender, recipient);
  const [blockedReq] = await pool.query<RowDataPacket[]>(
    `SELECT status FROM message_requests WHERE ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) AND status='blocked' LIMIT 1`,
    [sender, recipient, recipient, sender],
  );
  if (blockedReq.length > 0) throw new ChatError("Tương tác này không khả dụng do cài đặt riêng tư.", 403);
  if (await canMessage(sender, recipient)) throw new ChatError("Hai bạn đã có thể nhắn tin trực tiếp.", 409);
  if ((await getCommunityPrivacy(recipient)).allowMessages === "nobody") throw new ChatError("Tài khoản này không nhận yêu cầu tin nhắn.", 403);
  if ((await communityPrivacySchemaReady()) && !(await reserveChatRate(sender, "message_request", 10, 3600))) throw new ChatError("Bạn gửi quá nhiều yêu cầu. Hãy thử lại sau.", 429);
  const id = randomUUID();
  try {
    await pool.query(`INSERT INTO message_requests (id,sender_id,recipient_id,status) VALUES (?,?,?,'pending') ON DUPLICATE KEY UPDATE status=IF(status = 'declined', 'pending', status), updated_at=NOW(6), responded_at=IF(status = 'declined', NULL, responded_at)`, [id, sender, recipient]);
  } catch (e) { if (!isDuplicateError(e)) throw e; }
  const [rows] = await pool.query<RowDataPacket[]>(`SELECT r.id,r.sender_id,r.status,r.created_at,u.first_name,u.last_name,u.avatar_url FROM message_requests r JOIN users u ON u.id=r.sender_id WHERE r.sender_id=? AND r.recipient_id=? LIMIT 1`, [sender, recipient]);
  if (!rows[0]) throw new ChatError("Không thể tạo yêu cầu tin nhắn.", 503);
  if (rows[0].status === "blocked") throw new ChatError("Tương tác này không khả dụng do cài đặt riêng tư.", 403);
  return mapRequest(rows[0]);
}

export async function respondMessageRequest(viewerId: string, requestId: string, action: "accept" | "decline" | "block"): Promise<{ conversationId?: string }> {
  const viewer = idOf(viewerId), id = idOf(requestId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(`SELECT * FROM message_requests WHERE id=? AND recipient_id=? AND status='pending' FOR UPDATE`, [id, viewer]);
    if (!rows[0]) throw new ChatError("Yêu cầu không còn khả dụng.", 404);
    const sender = String(rows[0].sender_id);
    if (action !== "accept") {
      await conn.query(`UPDATE message_requests SET status=?, responded_at=NOW(6) WHERE id=?`, [action === "block" ? "blocked" : "declined", id]);
      if (action === "block") {
        await conn.query(`INSERT IGNORE INTO community_blocks (blocker_id, blocked_id) VALUES (?, ?)`, [viewer, sender]);
        await conn.query(`DELETE FROM follows WHERE (follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?)`, [viewer, sender, sender, viewer]);
      }
      await conn.commit();
      return {};
    }
    const key = directKeyFor(viewer, sender);
    const [existing] = await conn.query<RowDataPacket[]>(`SELECT id FROM conversations WHERE direct_key=? LIMIT 1 FOR UPDATE`, [key]);
    const conversationId = existing[0]?.id ? String(existing[0].id) : randomUUID();
    if (!existing[0]) await conn.query(`INSERT INTO conversations (id,type,direct_key) VALUES (?,'direct',?)`, [conversationId, key]);
    await conn.query(`INSERT IGNORE INTO conversation_members (conversation_id,user_id) VALUES (?,?),(?,?)`, [conversationId, viewer, conversationId, sender]);
    await conn.query(`UPDATE message_requests SET status='accepted', conversation_id=?, responded_at=NOW(6) WHERE id=?`, [conversationId, id]);
    await conn.commit();
    return { conversationId };
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

export async function hideConversationForUser(viewerId: string, conversationId: string): Promise<void> {
  const viewer = idOf(viewerId), conv = idOf(conversationId);
  const { isMember } = await getConversationPeerId(viewer, conv);
  if (!isMember) throw new ChatError("Bạn không có quyền với cuộc trò chuyện này.", 403);
  await pool.query(`INSERT INTO conversation_hidden (conversation_id,user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE hidden_at=NOW(6)`, [conv, viewer]);
}
