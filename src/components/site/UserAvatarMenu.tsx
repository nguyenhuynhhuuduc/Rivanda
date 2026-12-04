"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogoutForm } from "@/components/auth/LogoutForm";
import type { Language } from "@/lib/i18n";
import { t } from "@/lib/i18n";

type UserMenuUser = { id: string; displayName: string; avatarUrl: string | null; role: string };

function UserIcon() {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20c.9-3.2 3.4-5 7.5-5s6.6 1.8 7.5 5" /></svg>;
}

export function UserAvatarMenu({ user, language }: { user: UserMenuUser; language: Language }) {
  const [open, setOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageNonce, setImageNonce] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const staff = user.role === "admin";

  useEffect(() => {
    setImageFailed(false);
    // Profile saves can retain the same storage URL; force the browser to
    // revalidate the image when the server sends a refreshed user snapshot.
    setImageNonce((value) => value + 1);
  }, [user]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); ref.current?.querySelector<HTMLButtonElement>("button")?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [open]);

  return <div ref={ref} className="relative">
    <button type="button" aria-label={user.displayName} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="inline-flex min-h-10 max-w-[180px] items-center gap-2 rounded-full border border-line bg-card/40 px-1.5 py-1 text-sm transition hover:border-fg/40 hover:bg-card">
      <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-card text-fg">
        {user.avatarUrl && !imageFailed ? <img key={`${user.avatarUrl}-${imageNonce}`} src={`${user.avatarUrl}${user.avatarUrl.includes("?") ? "&" : "?"}v=${imageNonce}`} alt="" width={32} height={32} className="h-full w-full object-cover" onError={() => setImageFailed(true)} /> : <UserIcon />}
      </span>
      <span className="max-w-[105px] truncate text-left text-sm">{user.displayName}</span>
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m5 7 5 5 5-5" /></svg>
    </button>
    {open && <div role="menu" className="absolute right-0 top-12 z-50 min-w-52 rounded-xl border border-line bg-bg p-1.5 shadow-xl">
      <div className="border-b border-line px-3 py-2.5"><p className="truncate text-sm font-medium">{user.displayName}</p><p className="mt-0.5 text-xs text-muted">{staff ? t(language, "nav.roleAdmin") : t(language, "nav.roleMember")}</p></div>
      <Link role="menuitem" href={`/profile/${user.id}`} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.profile")}</Link>
      <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.account")}</Link>
      {staff && <Link role="menuitem" href="/admin" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.admin")}</Link>}
      <LogoutForm><button type="submit" className="block w-full rounded-md px-3 py-2.5 text-left text-sm hover:bg-card">{t(language, "nav.logout")}</button></LogoutForm>
    </div>}
  </div>;
}
