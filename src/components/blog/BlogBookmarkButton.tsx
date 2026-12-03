"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BookmarkIcon } from "@/components/icons";
import { toggleBlogBookmarkAction } from "@/app/(light)/documents/blog/actions";

export function BlogBookmarkButton({
  postId,
  slug,
  initialSaved,
  isLoggedIn,
}: {
  postId: string;
  slug: string;
  initialSaved: boolean;
  isLoggedIn: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [isPending, startTransition] = useTransition();

  if (!isLoggedIn) {
    const nextUrl = `/documents/blog/${encodeURIComponent(slug)}`;
    return (
      <Link
        href={`/login?next=${encodeURIComponent(nextUrl)}`}
        className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-fg transition hover:border-fg/40 hover:bg-card/60"
      >
        <BookmarkIcon filled={false} className="h-4 w-4 shrink-0" />
        <span>Lưu bài</span>
      </Link>
    );
  }

  function handleToggle() {
    const optimistic = !saved;
    setSaved(optimistic);
    startTransition(async () => {
      try {
        const result = await toggleBlogBookmarkAction(postId, slug);
        setSaved(result.saved);
      } catch {
        setSaved(!optimistic);
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={saved}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition disabled:opacity-60 ${
        saved
          ? "border-gold/60 bg-gold/10 text-link hover:bg-gold/15"
          : "border-line bg-surface text-fg hover:border-fg/40 hover:bg-card/60"
      }`}
    >
      <BookmarkIcon filled={saved} className="h-4 w-4 shrink-0" />
      <span>{saved ? "Đã lưu bài" : "Lưu bài"}</span>
    </button>
  );
}
