"use client";

import { useEffect, useRef, useState } from "react";
import { ShareIcon } from "@/components/icons";

export function BlogShareButton({ title }: { title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!url) return;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement("textarea");
        input.value = url;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setStatus("copied");
    } catch {
      setStatus("error");
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setStatus("idle"), 2200);
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-live="polite"
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
        status === "copied"
          ? "border-gold/60 bg-gold/10 text-link"
          : "border-line bg-surface text-fg hover:border-fg/40 hover:bg-card/60"
      }`}
    >
      <ShareIcon className="h-4 w-4 shrink-0" />
      <span>{status === "copied" ? "Đã sao chép link" : status === "error" ? "Không sao chép được" : "Chia sẻ"}</span>
    </button>
  );
}
