import Link from "next/link";
import { Markdown } from "@/components/Markdown";
import { CATEGORIES, SECTION_LABEL } from "@/lib/cyber-lab";
import { formatDate } from "@/lib/format";
import { DIFFICULTY_LABEL, type Post } from "@/lib/posts";
import { extractToc } from "@/lib/toc";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export async function PostArticle({
  post, backHref, backLabel, notice, actions, eyebrow, author, tagHref, children,
}: {
  post: Post; backHref: string; backLabel: string; notice?: string;
  actions?: React.ReactNode; eyebrow?: React.ReactNode; author?: React.ReactNode;
  tagHref?: (slug: string) => string; children?: React.ReactNode;
}) {
  const toc = extractToc(post.content ?? "");
  const language = await getLanguage();
  const hasToc = toc.length > 2;
  const cat = post.category ? CATEGORIES[post.category]?.label : null;
  const tags = Array.isArray(post.tags) ? post.tags : [];
  const published = post.publishedAt ?? post.createdAt;

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-fg">
        ← {backLabel}
      </Link>

      <div className={hasToc ? "mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_240px]" : "mt-8"}>
        <article className="min-w-0">
          {eyebrow !== undefined ? (
            <div className="flex flex-wrap items-center gap-2.5">{eyebrow}</div>
          ) : (
            <p className="text-xs uppercase tracking-[0.2em] text-link">
              {post.type === "hacking" ? SECTION_LABEL[post.section] : "Blog"}{cat ? ` · ${cat}` : ""}
            </p>
          )}
          <h1 className="mt-3 break-words font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{post.title}</h1>
          {post.summary && <p className="mt-4 break-words font-serif text-lg leading-relaxed text-muted sm:text-xl">{post.summary}</p>}

          {author ? (
            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line/80 bg-surface px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                {author}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted sm:text-sm">
                  {published && <time dateTime={new Date(published).toISOString()}>{formatDate(published)}</time>}
                  <span aria-hidden="true">·</span>
                  <span>{post.readMinutes} {tr(language, "phút đọc", "min read")}</span>
                  <span aria-hidden="true">·</span>
                  <span>{(post.viewCount ?? 0).toLocaleString(language === "vi" ? "vi-VN" : "en-US")} {tr(language, "lượt xem", "views")}</span>
                </div>
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
            </div>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                <span>{formatDate(published)}</span>
                <span>{post.readMinutes} {tr(language, "phút đọc", "min read")}</span>
                <span>{post.viewCount} {tr(language, "lượt xem", "views")}</span>
                {post.difficulty && <span className="rounded-full border border-line px-3 py-0.5">{DIFFICULTY_LABEL[post.difficulty]}</span>}
                {tags.map((t) => <span key={t.id} className="rounded-full border border-line px-3 py-0.5">{t.name}</span>)}
              </div>
              {actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
            </>
          )}

          {author && tags.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {tags.map((t) =>
                tagHref ? (
                  <Link
                    key={t.id}
                    href={tagHref(t.slug)}
                    className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted transition hover:border-gold/50 hover:text-fg"
                  >
                    #{t.name}
                  </Link>
                ) : (
                  <span key={t.id} className="rounded-full border border-line px-3 py-1 text-xs text-muted">#{t.name}</span>
                )
              )}
            </div>
          )}

          {notice && <p className="mt-8 rounded-md border border-gold/40 bg-gold/10 px-5 py-4 text-sm leading-relaxed">{notice}</p>}

          {post.coverFile && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/uploads/${post.coverFile}`}
              alt={post.title}
              className="mt-8 w-full rounded-xl border border-line/70 object-cover shadow-sm"
            />
          )}

          <div className="mt-10"><Markdown>{post.content ?? ""}</Markdown></div>
        </article>

        {hasToc && (
          <aside className="hidden lg:block">
            <nav aria-label={tr(language, "Mục lục", "Table of contents")} className="sticky top-24 rounded-xl border border-line/80 bg-surface/70 p-5 text-sm">
              <p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-link">{tr(language, "Mục lục", "Table of contents")}</p>
              <ul className="space-y-2">
                {toc.map((t) => (
                  <li key={t.id} className={t.level === 3 ? "pl-3" : ""}>
                    <a href={`#${t.id}`} className="block leading-snug text-muted transition hover:text-fg">{t.text}</a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        )}
      </div>
      {children}
    </div>
  );
}
