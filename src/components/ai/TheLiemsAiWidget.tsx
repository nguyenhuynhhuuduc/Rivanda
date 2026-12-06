"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Message = { role: "user" | "assistant"; text: string; sources?: Array<{ title: string; href: string; kind: string }> };
type Position = { x: number; y: number };
type DragState = { kind: "launcher" | "panel"; pointerId: number; startX: number; startY: number; startPosition: Position; moved: boolean };

const POSITION_KEY = "theliems-ai-position-v1";
const VIEWPORT_MARGIN = 12;

function clampPosition(position: Position, width: number, height: number, viewportWidth = window.innerWidth, viewportHeight = window.innerHeight): Position {
  return {
    x: Math.max(VIEWPORT_MARGIN, Math.min(position.x, Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN))),
    y: Math.max(VIEWPORT_MARGIN, Math.min(position.y, Math.max(VIEWPORT_MARGIN, viewportHeight - height - VIEWPORT_MARGIN))),
  };
}

export function TheLiemsAiWidget() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const previousOpen = useRef(false);
  const suppressLauncherClick = useRef(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [positionReady, setPositionReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Position>;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) setPosition({ x: Number(parsed.x), y: Number(parsed.y) });
      }
    } catch { /* Ignore unavailable or malformed localStorage. */ }
    setPositionReady(true);
  }, []);

  useEffect(() => {
    if (!positionReady) return;
    const frame = window.requestAnimationFrame(() => {
      const root = rootRef.current;
      const rect = root?.getBoundingClientRect();
      if (!root || !rect) return;
      const launcher = root.querySelector<HTMLElement>(".ai-assistant-launcher")?.getBoundingClientRect();
      let next = position ?? { x: rect.left, y: rect.top };
      if (open && !previousOpen.current && position && launcher) {
        next = {
          x: position.x - (launcher.left - rect.left),
          y: position.y - (launcher.top - rect.top),
        };
      }
      next = clampPosition(next, rect.width, rect.height);
      if (!position || next.x !== position.x || next.y !== position.y) {
        setPosition(next);
        try { window.localStorage.setItem(POSITION_KEY, JSON.stringify(next)); } catch { /* Ignore storage quota/private mode errors. */ }
      }
      previousOpen.current = open;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, position, positionReady]);

  useEffect(() => {
    if (!position) return;
    const handleResize = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const next = clampPosition(position, rect.width, rect.height);
      if (next.x === position.x && next.y === position.y) return;
      setPosition(next);
      try { window.localStorage.setItem(POSITION_KEY, JSON.stringify(next)); } catch { /* Ignore storage errors. */ }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [position]);

  function persistPosition(next: Position) {
    setPosition(next);
    try { window.localStorage.setItem(POSITION_KEY, JSON.stringify(next)); } catch { /* Ignore storage errors. */ }
  }

  function beginDrag(kind: DragState["kind"], event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (kind === "panel" && (event.target as HTMLElement).closest("button,a,input,textarea,select")) return;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startPosition = position ?? clampPosition({ x: rect.left, y: rect.top }, rect.width, rect.height);
    dragRef.current = { kind, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startPosition, moved: false };

    const handleMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== moveEvent.pointerId) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      if (drag.kind === "launcher") suppressLauncherClick.current = true;
      const currentRect = rootRef.current?.getBoundingClientRect();
      if (!currentRect) return;
      persistPosition(clampPosition({ x: drag.startPosition.x + dx, y: drag.startPosition.y + dy }, currentRect.width, currentRect.height));
      moveEvent.preventDefault();
    };
    const handleEnd = (endEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== endEvent.pointerId) return;
      dragRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
      if (drag.kind === "launcher" && drag.moved) window.setTimeout(() => { suppressLauncherClick.current = false; }, 0);
    };
    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
  }

  function resetPosition() {
    dragRef.current = null;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const next = clampPosition({
      x: window.innerWidth - rect.width - VIEWPORT_MARGIN,
      y: window.innerHeight - rect.height - VIEWPORT_MARGIN,
    }, rect.width, rect.height);
    persistPosition(next);
  }

  function closeAssistant() {
    const root = rootRef.current;
    const rect = root?.getBoundingClientRect();
    const launcher = root?.querySelector<HTMLElement>(".ai-assistant-launcher")?.getBoundingClientRect();
    if (open && rect && launcher) {
      persistPosition({
        x: position ? position.x + (launcher.left - rect.left) : launcher.left,
        y: position ? position.y + (launcher.top - rect.top) : launcher.top,
      });
    }
    setOpen(false);
  }

  async function send() {
    const message = draft.trim();
    if (!message || busy) return;
    setDraft(""); setError(null); setBusy(true);
    setMessages((items) => [...items, { role: "user", text: message }]);
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ message, language: document.documentElement.lang === "en" ? "en" : "vi", history: messages.slice(-6) }) });
      const data = await response.json() as { answer?: string; sources?: Message["sources"]; error?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || "AI chưa thể trả lời.");
      setMessages((items) => [...items, { role: "assistant", text: data.answer!, sources: data.sources }]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "AI chưa thể trả lời."); }
    finally { setBusy(false); }
  }

  function startNewConversation() { if (busy) return; setMessages([]); setError(null); setDraft(""); }

  const rootStyle = position ? { left: `${position.x}px`, top: `${position.y}px`, right: "auto", bottom: "auto" } : undefined;
  return <div ref={rootRef} className="ai-assistant" data-ai-assistant style={rootStyle}>
    {open && <section className="ai-assistant-panel" aria-label="TheLiems AI">
      <header className="ai-assistant-header" onPointerDown={(event) => beginDrag("panel", event)}><div className="ai-assistant-brand"><img src="/ai/loading.gif" alt="" width={38} height={34} /><div><strong>TheLiems AI</strong><span>Trợ lý khám phá website</span></div></div><div className="ai-assistant-header-actions"><button type="button" className="ai-assistant-reset" onClick={resetPosition} aria-label="Đặt lại vị trí trợ lý" title="Đặt lại vị trí">↘</button><button type="button" className="ai-assistant-new" onClick={startNewConversation} disabled={busy} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới">＋</button><button type="button" className="ai-assistant-close" onClick={closeAssistant} aria-label="Đóng trợ lý">×</button></div></header>
      <div className="ai-assistant-messages" aria-live="polite">
        {messages.length === 0 && <div className="ai-assistant-empty"><p>Xin chào! Tôi có thể giúp bạn tìm JourneyStory, Blog, Cyber Lab và nội dung công khai của cộng đồng.</p><div className="ai-assistant-suggestions">{["TheLiems có những khu vực nào?", "Gợi ý một hành trình", "Tìm bài viết Cyber Lab"].map((item) => <button type="button" key={item} onClick={() => setDraft(item)}>{item}</button>)}</div></div>}
        {messages.map((item, index) => <div className={`ai-assistant-message ${item.role}`} key={`${item.role}-${index}`}><div className="ai-assistant-bubble"><ReactMarkdown remarkPlugins={[remarkGfm]}>{item.text}</ReactMarkdown>{item.role === "assistant" && <button type="button" className="ai-assistant-copy" onClick={() => void navigator.clipboard?.writeText(item.text)} aria-label="Sao chép câu trả lời">Sao chép</button>}{item.sources && item.sources.length > 0 && <div className="ai-assistant-sources"><span>Nguồn công khai</span>{item.sources.slice(0, 4).map((source) => <Link key={`${source.href}-${source.title}`} href={source.href}>{source.title}</Link>)}</div>}</div></div>)}
        {busy && <div className="ai-assistant-thinking"><img src="/ai/loading.gif" alt="" width={28} height={25} /> Đang tìm thông tin công khai…</div>}
      </div>
      {error && <p className="ai-assistant-error" role="alert">{error}</p>}
      <form className="ai-assistant-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} maxLength={2000} placeholder="Hỏi TheLiems AI…" aria-label="Câu hỏi cho TheLiems AI" /><button type="submit" disabled={busy || !draft.trim()} aria-label="Gửi câu hỏi">➤</button></form>
    </section>}
    <button type="button" className="ai-assistant-launcher" onPointerDown={(event) => beginDrag("launcher", event)} onClick={() => { if (suppressLauncherClick.current) { suppressLauncherClick.current = false; return; } setOpen((value) => !value); }} aria-expanded={open} aria-label={open ? "Đóng TheLiems AI" : "Mở TheLiems AI"}><img src="/ai/loading.gif" alt="" width={48} height={43} /><span>TheLiems AI</span></button>
  </div>;
}
