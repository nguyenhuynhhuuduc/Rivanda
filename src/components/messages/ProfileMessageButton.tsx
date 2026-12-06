"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function ProfileMessageButton({ targetId }: { targetId: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false);
  async function start() { setBusy(true); try { const res = await fetch("/api/messages/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ peerUserId: targetId }) }); const data = await res.json() as { conversation?: { id: string } }; if (res.ok && data.conversation?.id) { router.push(`/messages?c=${encodeURIComponent(data.conversation.id)}`); return; } if (res.status === 403) { const request = await fetch("/api/messages/requests", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action: "send", recipientId: targetId }) }); if (request.ok) setSent(true); } } finally { setBusy(false); } }
  return <button type="button" onClick={() => void start()} disabled={busy || sent} className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-fg hover:border-gold hover:text-gold">{sent ? "Đã gửi yêu cầu" : busy ? "Đang mở…" : "Nhắn tin"}</button>;
}
