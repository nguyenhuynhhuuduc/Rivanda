"use client";

import { useEffect, useRef, useState } from "react";

type SessionStatus = "waiting" | "matched" | "ended" | "expired";
type Session = {
  id: string;
  status: SessionStatus;
  alias: string;
  partnerAlias: string | null;
  expiresAt: string;
  endedReason?: "peer_ended" | "peer_skipped" | "timeout" | null;
  partnerTyping?: boolean;
} | null;
type Message = { id: string; body: string; senderAlias: string; createdAt: string };
type Payload = {
  ok?: boolean;
  session?: Session;
  messages?: Message[];
  error?: string;
  moderation?: "warn" | "block" | "escalate";
  requiresConfirmation?: boolean;
  confirmationToken?: string;
  duplicate?: boolean;
};
type Connection = "connected" | "connecting" | "reconnecting" | "offline" | "ended";
type SessionAction = "block" | "leave" | "skip";

const REPORT_REASONS = ["Quấy rối", "Đe dọa", "Spam hoặc lừa đảo", "Nội dung tình dục không phù hợp", "Xâm phạm quyền riêng tư", "Lý do khác"];
const connectionLabel: Record<Connection, string> = { connected: "Đã kết nối", connecting: "Đang kết nối…", reconnecting: "Đang kết nối lại…", offline: "Ngoại tuyến", ended: "Đã kết thúc" };

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function isEnded(value: Session | null): boolean {
  return value?.status === "ended" || value?.status === "expired";
}

function anonymousLabel(alias: string | null): string {
  const suffix = alias?.match(/[a-f0-9]{4,}$/i)?.[0]?.slice(-4);
  if (!suffix) return "Người lạ";
  const number = Number.parseInt(suffix, 16) % 10_000;
  return `Người lạ #${String(number).padStart(4, "0")}`;
}

function MaskIcon({ className = "h-5 w-5" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8.5c1.5-2.2 4.2-3.5 8-3.5s6.5 1.3 8 3.5v4.2c0 3-2.5 5.3-5.5 5.3H9.5C6.5 18 4 15.7 4 12.7V8.5Z"/><path d="M7.2 11.2c1.2-1.2 2.5-1.2 3.8 0M13 11.2c1.3-1.2 2.6-1.2 3.8 0M9.5 15h5"/></svg>;
}

function FlagIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 5c3-2 5 2 8 0s5 1 6 2v8c-3-1-5-3-8-1s-5-2-6-1"/></svg>;
}

function SendIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>;
}

function ShuffleIcon() {
  return <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h3c4 0 5 10 9 10h6"/><path d="m18 14 3 3-3 3"/><path d="M3 17h3c1.5 0 2.5-1 3.3-2.2M14 7c.8-1.2 1.8-2 3.3-2H21"/><path d="m18 2 3 3-3 3"/></svg>;
}

function EndedIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v4A3.5 3.5 0 0 1 15.5 14h-3l-3.7 3v-3H8.5A3.5 3.5 0 0 1 5 10.5Z"/><path d="m5 5 14 14"/></svg>;
}

export function StrangerChatClient() {
  const [session, setSession] = useState<Session>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [systemNotice, setSystemNotice] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDescription, setReportDescription] = useState("");
  const [reportMessageId, setReportMessageId] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState("");
  const [warnPending, setWarnPending] = useState(false);
  const [confirmationToken, setConfirmationToken] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>("offline");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [newMessages, setNewMessages] = useState(0);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<SessionAction | null>(null);
  const [sessionActionPending, setSessionActionPending] = useState(false);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const sessionRef = useRef<Session>(null);
  const sourceRef = useRef<EventSource | null>(null);
  const fallbackRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousCount = useRef(0);
  const endedId = useRef<string | null>(null);
  const ended = isEnded(session);
  const waiting = session?.status === "waiting";

  useEffect(() => {
    if (!actionsOpen) return undefined;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) setActionsOpen(false);
    };
    document.addEventListener("click", closeOnOutsideClick);
    return () => document.removeEventListener("click", closeOnOutsideClick);
  }, [actionsOpen]);

  function clearTransport() {
    sourceRef.current?.close();
    sourceRef.current = null;
    if (fallbackRef.current) clearInterval(fallbackRef.current);
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    fallbackRef.current = null;
    heartbeatRef.current = null;
  }

  function setCurrentSession(next: Session) {
    if (sessionRef.current?.id !== next?.id) {
      setWarnPending(false);
      setConfirmationToken(null);
      setReportFeedback("");
    }
    sessionRef.current = next;
    setSession(next);
  }

  function applyPayload(payload: Payload) {
    const current = sessionRef.current;
    const incoming = payload.session ?? null;
    // A late snapshot from an old request must never resurrect an ended session.
    if (current && endedId.current === current.id && incoming?.id === current.id && !isEnded(incoming)) return;
    if (incoming && isEnded(incoming)) {
      if (endedId.current !== incoming.id) {
        endedId.current = incoming.id;
        setSystemNotice(incoming.endedReason === "timeout" ? "Cuộc trò chuyện đã kết thúc do hết thời gian." : "Người lạ đã thoát cuộc trò chuyện.");
      }
      clearTransport();
      setNotice("");
      setConnection("ended");
      setCurrentSession(incoming);
    } else if (incoming) {
      setCurrentSession(incoming);
    } else if (!isEnded(current)) {
      setCurrentSession(null);
    }
    if (payload.messages) setMessages(payload.messages);
  }

  async function refresh() {
    const response = await fetch("/api/discovery/stranger-chat", { cache: "no-store" });
    const payload = (await response.json()) as Payload;
    if (!response.ok) throw new Error(payload.error || "Stranger Chat chưa sẵn sàng.");
    applyPayload(payload);
    return payload;
  }

  useEffect(() => {
    void refresh().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Không thể tải phiên."));
    return () => clearTransport();
  }, []);

  useEffect(() => {
    clearTransport();
    if (!session || isEnded(session)) return undefined;
    const sessionId = session.id;
    const reconnectNotice = () => {
      const current = sessionRef.current;
      if (!current || current.id !== sessionId || isEnded(current)) return;
      setConnection("reconnecting");
      setNotice("Mất kết nối tạm thời; đang thử kết nối lại…");
    };
    if (typeof EventSource === "undefined") {
      setConnection("connecting");
      fallbackRef.current = setInterval(() => {
        const current = sessionRef.current;
        if (!current || current.id !== sessionId || isEnded(current)) return;
        void refresh().then(() => setConnection("connected")).catch(reconnectNotice);
      }, 3000);
      return () => clearTransport();
    }
    setConnection("connecting");
    const source = new EventSource("/api/discovery/stranger-chat/stream", { withCredentials: true });
    sourceRef.current = source;
    const handleSnapshot = (event: Event) => {
      try {
        applyPayload(JSON.parse((event as MessageEvent).data) as Payload);
        if (!isEnded(sessionRef.current)) {
          setConnection("connected");
          setNotice("");
        }
      } catch {
        reconnectNotice();
      }
    };
    source.addEventListener("snapshot", handleSnapshot);
    source.addEventListener("session-ended", handleSnapshot);
    source.onopen = () => { if (!isEnded(sessionRef.current)) setConnection("connected"); };
    source.onerror = reconnectNotice;
    return () => { source.close(); if (sourceRef.current === source) sourceRef.current = null; };
  }, [session?.id, session?.status]);

  useEffect(() => {
    if (!session || isEnded(session)) return undefined;
    const sessionId = session.id;
    heartbeatRef.current = setInterval(() => {
      const current = sessionRef.current;
      if (!current || current.id !== sessionId || isEnded(current)) return;
      void fetch("/api/discovery/stranger-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "heartbeat", sessionId }) })
        .then(async (response) => { if (!response.ok) throw new Error(); return response.json() as Promise<Payload>; })
        .then((payload) => applyPayload(payload))
        .catch(() => {
          const latest = sessionRef.current;
          if (latest?.id === sessionId && !isEnded(latest)) {
            setConnection("reconnecting");
            setNotice("Mất kết nối tạm thời; đang thử kết nối lại…");
          }
        });
    }, 15000);
    return () => { if (heartbeatRef.current) clearInterval(heartbeatRef.current); heartbeatRef.current = null; };
  }, [session?.id, session?.status]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || messages.length <= previousCount.current) { previousCount.current = messages.length; return; }
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 96;
    if (nearBottom) endRef.current?.scrollIntoView({ block: "nearest" });
    else setNewMessages((value) => value + (messages.length - previousCount.current));
    previousCount.current = messages.length;
  }, [messages.length]);

  useEffect(() => {
    if (!ended) return;
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
  }, [ended]);

  async function action(body: Record<string, unknown>) {
    const response = await fetch("/api/discovery/stranger-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = (await response.json()) as Payload;
    if (!response.ok) {
      if (!(sessionRef.current && isEnded(sessionRef.current))) setNotice(payload.error || "Không thể thực hiện.");
      return payload;
    }
    if (!isEnded(sessionRef.current)) setNotice("");
    if (payload.session !== undefined) applyPayload(payload);
    else if (payload.messages) setMessages(payload.messages);
    return payload;
  }

  async function start() {
    clearTransport();
    endedId.current = null;
    setCurrentSession(null);
    setMessages([]);
    setSystemNotice("");
    setNotice("");
    setConnection("connecting");
    await action({ action: "start", ageConfirmed, termsVersion: "anonymous-v1" });
  }

  function requestSessionAction(next: SessionAction) {
    if (!sessionRef.current || isEnded(sessionRef.current) || sessionActionPending) return;
    setActionsOpen(false);
    setConfirmAction(next);
  }

  async function performSessionAction() {
    const current = sessionRef.current;
    const next = confirmAction;
    if (!current || !next || isEnded(current) || sessionActionPending) return;
    setSessionActionPending(true);
    setConfirmAction(null);
    setActionsOpen(false);
    try {
      const payload = await action({ action: next, sessionId: current.id });
      if (payload.error) {
        setNotice(payload.error);
        return;
      }
    } catch {
      setNotice("Không thể cập nhật cuộc trò chuyện. Hãy thử lại.");
      return;
    } finally {
      setSessionActionPending(false);
    }
    clearTransport();
    endedId.current = current.id;
    setCurrentSession({ ...current, status: next === "skip" ? "expired" : "ended", endedReason: next === "skip" ? "peer_skipped" : "peer_ended" });
    setSystemNotice(next === "block" ? "Cuộc trò chuyện đã kết thúc." : next === "skip" ? "Bạn đã rời cuộc trò chuyện." : "Bạn đã kết thúc cuộc trò chuyện.");
    setNotice("");
    setConnection("ended");
  }

  function resizeComposer() {
    const node = composerRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }

  function sendTyping(typing: boolean) {
    const current = sessionRef.current;
    if (!current || current.status !== "matched") return;
    void fetch("/api/discovery/stranger-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "typing", sessionId: current.id, typing }) }).catch(() => undefined);
  }

  function scheduleTyping() {
    sendTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => sendTyping(false), 2000);
  }

  async function send(confirmModeration = false) {
    const current = sessionRef.current;
    if (!current || current.status !== "matched" || !text.trim() || sending) return;
    if (confirmModeration && !confirmationToken) return;
    setSending(true);
    setSendFailed(false);
    setReportFeedback("");
    sendTyping(false);
    try {
      const payload = await action({
        action: "send",
        sessionId: current.id,
        text,
        confirmModeration,
        ...(confirmModeration && confirmationToken ? { confirmationToken } : {}),
      });
      if (!payload.error) {
        setText("");
        setWarnPending(false);
        setConfirmationToken(null);
        if (composerRef.current) { composerRef.current.style.height = "auto"; composerRef.current.focus(); }
      } else {
        setSendFailed(true);
        if (payload.requiresConfirmation === true && typeof payload.confirmationToken === "string" && payload.confirmationToken.length > 0) {
          setWarnPending(true);
          setConfirmationToken(payload.confirmationToken);
          setNotice(`${payload.error} Bạn có thể chỉnh sửa hoặc gửi lại sau khi đã xem cảnh báo.`);
        } else {
          setWarnPending(false);
          setConfirmationToken(null);
        }
      }
    } catch {
      setSendFailed(true);
      setWarnPending(false);
      setConfirmationToken(null);
      setNotice("Không gửi được tin nhắn. Bạn có thể thử lại.");
    } finally {
      setSending(false);
    }
  }

  async function report() {
    const current = sessionRef.current;
    if (!current || reportSubmitting) return;
    setReportSubmitting(true);
    setReportFeedback("");
    try {
      const payload = await action({
        action: "report",
        sessionId: current.id,
        messageId: reportMessageId,
        reason: reportReason,
        description: reportDescription,
      });
      if (!payload.error) {
        setReportOpen(false);
        setReportDescription("");
        setReportMessageId(null);
        setNotice("");
        setReportFeedback("Đã gửi báo cáo. Cảm ơn bạn đã giúp giữ cộng đồng an toàn.");
      } else {
        setNotice(payload.error);
        if (payload.duplicate) {
          setReportOpen(false);
          setReportDescription("");
          setReportMessageId(null);
        }
      }
    } catch {
      setNotice("Không thể gửi báo cáo lúc này. Vui lòng thử lại.");
    } finally {
      setReportSubmitting(false);
    }
  }

  return <div className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
    <div className="flex flex-none items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy-deep text-gold" aria-hidden="true"><MaskIcon /></div><div className="min-w-0"><h2 className="truncate text-base font-semibold text-fg">{session ? anonymousLabel(session.partnerAlias) : "Chat với người lạ"}</h2><p className="flex items-center gap-1.5 truncate text-xs text-muted" aria-live="polite"><span className={`inline-block h-1.5 w-1.5 rounded-full ${ended ? "bg-muted" : connection === "connected" ? "bg-success" : "bg-warning"}`} />{session ? (ended ? "Đã rời cuộc trò chuyện" : connectionLabel[connection]) : "Ẩn danh, an toàn và tôn trọng"}</p></div></div>
      {session && <div ref={actionsRef} className="relative flex shrink-0 items-center gap-2"><button type="button" aria-label="Báo cáo cuộc trò chuyện" onClick={() => { setReportMessageId(null); setReportOpen(true); }} className="grid h-9 w-9 place-items-center rounded-full text-gold hover:bg-card"><FlagIcon /></button><button type="button" aria-label="Tùy chọn cuộc trò chuyện" aria-expanded={actionsOpen} onClick={() => setActionsOpen((open) => !open)} className="grid h-9 w-9 place-items-center rounded-full border border-line text-sm text-muted hover:bg-card">•••</button>{actionsOpen && !ended && <div className="absolute right-0 top-11 z-20 w-44 rounded-xl border border-line bg-surface p-1.5 shadow-xl"><button type="button" disabled={sessionActionPending} onClick={() => requestSessionAction("block")} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-card disabled:opacity-50">Chặn người này</button><button type="button" disabled={sessionActionPending} onClick={() => requestSessionAction("leave")} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-card disabled:opacity-50">Kết thúc</button></div>}</div>}
    </div>
    {!session && <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 p-6 text-center"><div className="grid h-14 w-14 place-items-center rounded-full bg-navy-deep text-gold" aria-hidden="true"><MaskIcon className="h-7 w-7" /></div><p className="max-w-md text-sm leading-6 text-muted">Trò chuyện văn bản ẩn danh với một thành viên ngẫu nhiên.</p><label className="flex max-w-md items-start gap-3 text-left text-sm text-fg"><input type="checkbox" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} className="mt-1" /> Tôi xác nhận đủ 18 tuổi và đồng ý quy tắc Chat với người lạ.</label><button type="button" disabled={!ageConfirmed} onClick={() => void start()} className="rounded-full bg-gold px-5 py-3 font-semibold text-navy-deep transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">Bắt đầu tìm người lạ</button></div>}
    {session && <><div ref={listRef} onScroll={(event) => { const node = event.currentTarget; if (node.scrollHeight - node.scrollTop - node.clientHeight < 96) setNewMessages(0); }} className="stranger-chat-scroll relative min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 sm:p-6" aria-live="polite">
      {waiting && <div className="flex h-full items-center justify-center text-center text-sm text-muted"><div><div className="mx-auto mb-3 h-3 w-3 animate-pulse rounded-full bg-gold" /><p>Đang tìm một người phù hợp…</p><p className="mt-1 text-xs">Bạn có thể kết thúc bất cứ lúc nào.</p></div></div>}
      {session.status === "matched" && !messages.length && <p className="py-10 text-center text-sm text-muted">Chưa có tin nhắn. Hãy bắt đầu trò chuyện thân thiện.</p>}
      {messages.map((message, index) => { const previous = messages[index - 1]; const grouped = previous?.senderAlias === message.senderAlias && new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 120000; const mine = message.senderAlias === session.alias; return <div key={message.id} className={`group flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[min(80%,36rem)] ${grouped ? "mt-0.5" : "mt-2"}`}><div className={`w-fit max-w-full rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine ? "ml-auto rounded-br-md bg-gold text-navy-deep" : "rounded-bl-md bg-navy-deep text-white"}`}><p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p></div><div className={`mt-1 flex items-center gap-2 text-[10px] text-muted ${mine ? "justify-end" : "justify-start"}`}><span>{timeLabel(message.createdAt)}</span><button type="button" onClick={() => { setReportMessageId(message.id); setReportOpen(true); }} className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100" aria-label="Báo cáo tin nhắn">Báo cáo</button></div></div></div>; })}
      {ended && <div className="mx-auto mt-8 max-w-sm rounded-2xl border border-line bg-card/80 px-5 py-5 text-center" role="status"><div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-gold/20 text-gold" aria-hidden="true"><EndedIcon /></div><p className="mt-3 font-semibold text-fg">{systemNotice || "Người lạ đã thoát cuộc trò chuyện."}</p><p className="mt-1 text-xs leading-5 text-muted">Bạn có thể tiếp tục tìm kiếm một người mới.</p></div>}
      {session.status === "matched" && session.partnerTyping && <div className="pointer-events-none absolute bottom-4 left-4 rounded-full border border-line bg-card/95 px-3 py-1.5 text-xs text-muted shadow-sm" role="status">••• Người lạ đang nhập…</div>}
      <div ref={endRef} />
    </div>
    {newMessages > 0 && <button type="button" onClick={() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); setNewMessages(0); }} className="absolute bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-navy-deep shadow-lg">Tin nhắn mới ({newMessages})</button>}
    <div className="flex-none border-t border-line bg-surface/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:p-4">
      {ended ? <div className="flex flex-col items-stretch gap-3"><button type="button" onClick={() => void start()} className="w-full rounded-xl bg-gold px-4 py-3 text-sm font-semibold text-navy-deep transition hover:brightness-105"><span className="inline-flex items-center gap-2"><ShuffleIcon />Tìm người tiếp theo</span></button><button type="button" onClick={() => { clearTransport(); endedId.current = null; setCurrentSession(null); setMessages([]); setSystemNotice(""); setNotice(""); }} className="self-center text-xs text-muted transition hover:text-fg">Về màn hình bắt đầu</button></div> : waiting ? <div className="flex items-center justify-between gap-3"><p className="text-xs text-muted">Đang chờ ghép…</p><button type="button" onClick={() => requestSessionAction("leave")} disabled={sessionActionPending} className="rounded-full border border-danger px-3 py-2 text-xs text-danger disabled:opacity-50">Kết thúc</button></div> : <><div className="flex items-end gap-2"><textarea ref={composerRef} value={text} onChange={(event) => { setText(event.target.value); if (warnPending || confirmationToken) { setWarnPending(false); setConfirmationToken(null); } resizeComposer(); scheduleTyping(); }} onBlur={() => sendTyping(false)} onKeyDown={(event) => { if (event.nativeEvent.isComposing) return; if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} maxLength={2000} rows={1} placeholder="Nhập tin nhắn…" className="max-h-[120px] min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl border border-line bg-card px-4 py-2.5 text-sm leading-6 text-fg outline-none focus:border-gold" aria-label="Tin nhắn" />{warnPending && confirmationToken && <button type="button" disabled={sending} onClick={() => void send(true)} className="rounded-xl border border-warning px-3 py-2 text-xs text-warning">Gửi lại</button>}<button type="button" aria-label="Gửi tin nhắn" disabled={sending || !text.trim()} onClick={() => void send()} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-gold text-navy-deep shadow-sm transition hover:brightness-105 disabled:opacity-50"><SendIcon /></button></div><div className="mt-3 flex items-center justify-between border-t border-line/70 pt-3"><button type="button" onClick={() => requestSessionAction("skip")} disabled={sessionActionPending} className="inline-flex items-center gap-1.5 text-xs font-medium text-link hover:underline disabled:opacity-50"><ShuffleIcon />Người tiếp theo</button><button type="button" onClick={() => requestSessionAction("leave")} disabled={sessionActionPending} className="text-xs font-medium text-danger hover:underline disabled:opacity-50">Kết thúc cuộc trò chuyện</button></div></>}{sendFailed && <p className="mt-2 text-xs text-danger" role="alert">Gửi chưa thành công. Bạn có thể thử lại.</p>}
    </div></>}
    {confirmAction && <div className="absolute inset-0 z-30 grid place-items-center bg-black/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !sessionActionPending) setConfirmAction(null); }}><div role="dialog" aria-modal="true" aria-labelledby="stranger-action-title" className="w-full max-w-sm rounded-2xl border border-line bg-card p-5 shadow-2xl"><h3 id="stranger-action-title" className="text-base font-semibold text-fg">{confirmAction === "block" ? "Chặn người lạ này?" : confirmAction === "skip" ? "Tìm người tiếp theo?" : "Kết thúc cuộc trò chuyện?"}</h3><p className="mt-2 text-sm leading-6 text-muted">{confirmAction === "block" ? "Sau khi chặn, cuộc trò chuyện sẽ kết thúc và hai bạn sẽ không được ghép đôi lại." : confirmAction === "skip" ? "Cuộc trò chuyện hiện tại sẽ kết thúc để bạn tìm một người mới." : "Cuộc trò chuyện hiện tại sẽ kết thúc. Bạn vẫn có thể báo cáo phiên này trong thời gian lưu trữ."}</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={sessionActionPending} onClick={() => setConfirmAction(null)} className="rounded-full border border-line px-4 py-2 text-sm text-fg disabled:opacity-50">Hủy</button><button type="button" disabled={sessionActionPending} onClick={() => void performSessionAction()} className={`rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${confirmAction === "block" ? "bg-danger" : "bg-gold text-navy-deep"}`}>{sessionActionPending ? "Đang xử lý…" : confirmAction === "block" ? "Chặn và kết thúc" : confirmAction === "skip" ? "Tìm người tiếp theo" : "Kết thúc"}</button></div></div></div>}
    {reportOpen && <div role="dialog" aria-modal="true" className="absolute inset-x-4 bottom-20 z-20 rounded-2xl border border-line bg-card p-4 shadow-xl"><h3 className="font-semibold text-fg">{reportMessageId ? "Báo cáo tin nhắn" : "Báo cáo cuộc trò chuyện"}</h3><label className="mt-3 block text-sm text-fg">Lý do<select value={reportReason} onChange={(event) => setReportReason(event.target.value)} disabled={reportSubmitting} className="mt-1 block w-full rounded-lg border border-line bg-surface p-2">{REPORT_REASONS.map((reason) => <option key={reason}>{reason}</option>)}</select></label><textarea value={reportDescription} onChange={(event) => setReportDescription(event.target.value)} disabled={reportSubmitting} maxLength={500} placeholder="Mô tả thêm (không bắt buộc)" className="mt-3 min-h-20 w-full rounded-lg border border-line bg-surface p-2 text-sm"/><div className="mt-3 flex justify-end gap-2"><button type="button" disabled={reportSubmitting} onClick={() => { setReportOpen(false); setReportMessageId(null); }} className="rounded-lg border border-line px-4 py-2 text-sm disabled:opacity-50">Hủy</button><button type="button" disabled={reportSubmitting} onClick={() => void report()} className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy-deep disabled:opacity-50">{reportSubmitting ? "Đang gửi…" : "Gửi báo cáo"}</button></div></div>}
    {reportFeedback && <p role="status" className="flex-none border-t border-line bg-card/80 p-3 text-sm text-success">{reportFeedback}</p>}
    {notice && <p role="alert" className="flex-none border-t border-red-200 bg-red-50/40 p-3 text-sm text-red-700">{notice}</p>}
  </div>;
}
