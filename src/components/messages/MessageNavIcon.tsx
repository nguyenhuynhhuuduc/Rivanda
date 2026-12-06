"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/kit";
import type { ConversationSummary, ConversationPeer } from "@/lib/chat/store";
import { subscribeChatEvents } from "./realtime-client";
import styles from "./MessageNavIcon.module.css";
import { useLanguage } from "@/lib/i18n-client";
import { tr } from "@/lib/i18n";

const SOUND_KEY = "theliems:messenger-sound-enabled";
const SOUND_CLAIM_KEY = "theliems:messenger-sound-claim";
const SOUND_LAST_PLAY_KEY = "theliems:messenger-sound-last-play";

function formatRelativeTime(iso: string | null, language: "vi" | "en"): string {
  if (!iso) return "";
  const date = new Date(iso);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (!Number.isFinite(diff)) return "";
  if (diff < 45) return tr(language, "Vừa xong", "Just now");
  if (diff < 3600) return `${Math.max(1, Math.floor(diff / 60))}${language === "vi" ? " phút" : "m"}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${language === "vi" ? " giờ" : "h"}`;
  return date.toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
  });
}

function conversationPreview(conversation: ConversationSummary, language: "vi" | "en"): string {
  if (!conversation.lastMessage) return tr(language, "Chưa có tin nhắn", "No messages yet");
  if (conversation.lastMessage.body.trim()) return conversation.lastMessage.body;
  return tr(language, "Đã gửi một hình ảnh", "Sent an image");
}

function claimSound(messageId: string, tabId: string): boolean {
  try {
    const now = Date.now();
    const lastPlayedAt = Number(window.localStorage.getItem(SOUND_LAST_PLAY_KEY) ?? 0);
    if (Number.isFinite(lastPlayedAt) && now - lastPlayedAt < 350) return false;
    const existing = window.localStorage.getItem(SOUND_CLAIM_KEY);
    if (existing) {
      const parsed = JSON.parse(existing) as { id?: string; expiresAt?: number };
      if (parsed.id === messageId && Number(parsed.expiresAt) > now) return false;
    }
    window.localStorage.setItem(
      SOUND_CLAIM_KEY,
      JSON.stringify({ id: messageId, tabId, expiresAt: now + 1800 }),
    );
    window.localStorage.setItem(SOUND_LAST_PLAY_KEY, String(now));
    const stored = JSON.parse(window.localStorage.getItem(SOUND_CLAIM_KEY) ?? "null") as {
      id?: string;
      tabId?: string;
    } | null;
    return stored?.id === messageId && stored.tabId === tabId;
  } catch {
    return true;
  }
}

function playIncomingSound(messageId: string, tabId: string): void {
  try {
    if (window.localStorage.getItem(SOUND_KEY) === "off") return;
  } catch {
    // Optional preference; storage restrictions must not break chat.
  }
  if (!claimSound(messageId, tabId)) return;
  const audio = new Audio("/audio/amthanhtinnhan.mp3");
  audio.preload = "auto";
  audio.volume = 0.45;
  void audio.play().catch(() => {
    // Browser autoplay policy may require a prior user gesture.
  });
}

function PeerPresence({ peer }: { peer: ConversationPeer }) {
  return <span className={`${styles.presenceDot} ${peer.online ? styles.presenceOnline : ""}`} aria-hidden="true" />;
}

export function MessageNavIcon({
  userId,
  initialUnread,
  initialConversations,
}: {
  userId: string;
  initialUnread: number;
  initialConversations?: ConversationSummary[];
}) {
  const language = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tabIdRef = useRef<string>("");
  const playedRef = useRef<Set<string>>(new Set());
  const requestRef = useRef<AbortController | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>(initialConversations ?? []);
  const [unread, setUnread] = useState(
    initialConversations ? initialConversations.filter((item) => item.unreadCount > 0).length : initialUnread,
  );
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [requestCount, setRequestCount] = useState(0);

  const active = pathname === "/messages" || pathname.startsWith("/messages/");

  useEffect(() => {
    tabIdRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    try {
      setSoundEnabled(window.localStorage.getItem(SOUND_KEY) !== "off");
    } catch {
      setSoundEnabled(true);
    }
  }, []);

  const refreshConversations = useCallback(async (showSpinner = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/messages/conversations", {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      const data = (await response.json()) as { conversations?: ConversationSummary[]; error?: string };
      if (!response.ok) throw new Error(data.error || tr(language, "Chưa tải được cuộc trò chuyện.", "Conversations could not be loaded."));
      const next = Array.isArray(data.conversations) ? data.conversations : [];
      setConversations(next);
      setUnread(next.filter((item) => item.unreadCount > 0).length);
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setError(err instanceof Error ? err.message : tr(language, "Chưa tải được cuộc trò chuyện.", "Conversations could not be loaded."));
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [language]);

  useEffect(() => {
    void refreshConversations(false);
    void fetch("/api/messages/requests", { cache: "no-store", credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).then((d: { requests?: unknown[] } | null) => setRequestCount(Array.isArray(d?.requests) ? d!.requests!.length : 0)).catch(() => undefined);
    return () => requestRef.current?.abort();
  }, [refreshConversations, userId]);

  useEffect(() => {
    const unsubscribe = subscribeChatEvents((event) => {
      if (event.type === "message:new" && event.message.senderId !== userId) {
        if (!playedRef.current.has(event.message.id)) {
          playedRef.current.add(event.message.id);
          if (playedRef.current.size > 100) {
            const oldest = playedRef.current.values().next().value as string | undefined;
            if (oldest) playedRef.current.delete(oldest);
          }
          playIncomingSound(event.message.id, tabIdRef.current);
        }
        void refreshConversations(false);
      } else if (event.type === "message:read" && event.byUserId === userId) {
        void refreshConversations(false);
      }
    });
    return unsubscribe;
  }, [refreshConversations, userId]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => setOpen(false), [pathname]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return conversations;
    return conversations.filter((conversation) =>
      `${conversation.peer.displayName} ${conversation.lastMessage?.body ?? ""}`.toLocaleLowerCase().includes(query),
    );
  }, [conversations, search]);

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      // Optional preference only.
    }
  }

  function openConversation(id: string) {
    setOpen(false);
    router.push(`/messages?c=${encodeURIComponent(id)}`);
  }

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void refreshConversations(false);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="navbar-messages-panel"
        aria-label={`${tr(language, "Tin nhắn", "Messages")}${unread ? `, ${unread} ${tr(language, "cuộc trò chuyện chưa đọc", "unread conversations")}` : ""}`}
        title={tr(language, "Tin nhắn", "Messages")}
        className={`${styles.trigger} ${active || open ? styles.triggerOpen : ""}`}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 17.5 3.5 21l3.9-1.2A8.5 8.5 0 1 0 5 17.5Z" />
          <path d="M9 11.5h.01M12 11.5h.01M15 11.5h.01" strokeWidth="2.4" />
        </svg>
        {unread > 0 && <span aria-hidden="true" className={styles.badge}>{unread > 99 ? "99+" : unread}</span>}
      </button>

      {open && (
        <div id="navbar-messages-panel" role="dialog" aria-label={tr(language, "Cuộc trò chuyện", "Conversations")} className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.title}>{tr(language, "Tin nhắn", "Messages")}</h2>
              <p className={styles.subtitle}>{unread ? `${unread} ${tr(language, "cuộc trò chuyện chưa đọc", "unread conversations")}` : tr(language, "Đã xem hết", "All caught up")}</p>
            </div>
            <button type="button" onClick={toggleSound} className={styles.soundButton} aria-pressed={soundEnabled} title={tr(language, "Âm thanh thông báo", "Notification sound")}>
              {soundEnabled ? "🔔" : "🔕"}
              <span className="sr-only">{soundEnabled ? tr(language, "Tắt âm thanh", "Mute sound") : tr(language, "Bật âm thanh", "Enable sound")}</span>
            </button>
          </div>
          <label className={styles.searchWrap}>
            <span className={styles.searchIcon} aria-hidden="true">⌕</span>
            <span className="sr-only">{tr(language, "Tìm cuộc trò chuyện", "Search conversations")}</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tr(language, "Tìm kiếm cuộc trò chuyện…", "Search conversations…")} className={styles.searchInput} />
          </label>

          <div className={styles.list}>
            {loading && conversations.length === 0 && <p className={styles.state}>{tr(language, "Đang tải…", "Loading…")}</p>}
            {error && <p role="alert" className={styles.state}>{error}</p>}
            {!loading && !error && filtered.length === 0 && <p className={styles.state}>{search ? tr(language, "Không tìm thấy cuộc trò chuyện.", "No conversations found.") : tr(language, "Chưa có cuộc trò chuyện nào.", "No conversations yet.")}</p>}
            {filtered.map((conversation) => (
              <button key={conversation.id} type="button" onClick={() => openConversation(conversation.id)} className={`${styles.conversation} ${conversation.unreadCount > 0 ? styles.conversationUnread : ""}`}>
                <span className={styles.avatarWrap}><Avatar name={conversation.peer.displayName} url={conversation.peer.avatarUrl} size={42} /><PeerPresence peer={conversation.peer} /></span>
                <span className={styles.conversationBody}>
                  <span className={styles.conversationTop}><strong>{conversation.peer.displayName}</strong><time dateTime={conversation.updatedAt}>{formatRelativeTime(conversation.updatedAt, language)}</time></span>
                  <span className={styles.conversationBottom}><span className={styles.preview}>{conversationPreview(conversation, language)}</span>{conversation.unreadCount > 0 && <span className={styles.unreadPill}>{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>}</span>
                </span>
              </button>
            ))}
          </div>
          <Link href="/messages?tab=requests" className={styles.footer} onClick={() => setOpen(false)}>{tr(language, "Tin nhắn chờ", "Message requests")}{requestCount > 0 ? ` (${requestCount})` : ""}</Link>
          <Link href="/messages" className={styles.footer} onClick={() => setOpen(false)}>{tr(language, "Xem tất cả trong Messenger", "View all in Messenger")} <span aria-hidden="true">→</span></Link>
        </div>
      )}
    </div>
  );
}
