"use client";

import { useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

export function LanguageSwitcher({ language }: { language: Language }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); ref.current?.querySelector<HTMLButtonElement>("button")?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [open]);

  const select = (next: Language) => {
    if (next === language) { setOpen(false); return; }
    document.cookie = `theliems_locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    window.dispatchEvent(new Event("theliems:locale-change"));
    window.location.reload();
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={tr(language, "Ngôn ngữ", "Language")} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted transition hover:bg-card hover:text-fg">
        <span aria-hidden="true">{language === "vi" ? "VI" : "EN"}</span>
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m5 7 5 5 5-5" /></svg>
      </button>
      {open && <div role="menu" className="absolute right-0 top-11 z-50 min-w-36 rounded-lg border border-line bg-bg p-1 shadow-xl">
        <button type="button" role="menuitem" aria-current={language === "vi" ? "true" : undefined} onClick={() => select("vi")} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-card">{tr(language, "Tiếng Việt", "Vietnamese")}</button>
        <button type="button" role="menuitem" aria-current={language === "en" ? "true" : undefined} onClick={() => select("en")} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-card">English</button>
      </div>}
    </div>
  );
}
