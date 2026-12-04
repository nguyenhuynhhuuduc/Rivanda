import Link from "next/link";
import { BlogListItem } from "@/components/blog/BlogListItem";
import { btnOutline, btnPrimary, Chip, Container, Eyebrow, Pagination } from "@/components/ui/kit";
import { listBlogEntries } from "@/lib/blog-list";
import { blogFoundationReady, getBlogTagBySlug, listBlogTopics, type BlogSort } from "@/lib/blog-read";
import { getCurrentUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Blog",
  description: "Chia sẻ kinh nghiệm du lịch, nấu ăn, đời sống, làm đẹp, sức khỏe và những góc nhìn đáng đọc trên TheLiems.",
  alternates: { canonical: "/documents/blog" },
};
const PAGE_SIZE = 12;

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; topic?: string; tag?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const topic = typeof sp.topic === "string" && sp.topic.length <= 120 ? sp.topic.trim() : "";
  const tag = typeof sp.tag === "string" && sp.tag.length <= 60 ? sp.tag.trim().toLowerCase() : "";
  const sort: BlogSort = sp.sort === "popular" ? "popular" : "newest";

  const [ready, topics, user, activeTag, language] = await Promise.all([
    blogFoundationReady(),
    listBlogTopics(),
    getCurrentUser(),
    tag ? getBlogTagBySlug(tag) : Promise.resolve(null),
    getLanguage(),
  ]);

  const rawPage = typeof sp.page === "string" ? Number.parseInt(sp.page, 10) : 1;
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && Number.isSafeInteger((rawPage - 1) * PAGE_SIZE) ? rawPage : 1;

  const { entries, total } = await listBlogEntries({
    q: q || undefined,
    topic: topic || undefined,
    tag: tag || undefined,
    sort,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  const buildHref = (overrides: { q?: string; topic?: string; tag?: string; sort?: BlogSort; page?: number }) => {
    const nextQ = overrides.q !== undefined ? overrides.q : q;
    const nextTopic = overrides.topic !== undefined ? overrides.topic : topic;
    const nextTag = overrides.tag !== undefined ? overrides.tag : tag;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sort;
    const nextPage = overrides.page ?? 1;

    const query = new URLSearchParams();
    if (nextQ) query.set("q", nextQ);
    if (nextTopic) query.set("topic", nextTopic);
    if (nextTag) query.set("tag", nextTag);
    if (nextSort === "popular") query.set("sort", "popular");
    if (nextPage > 1) query.set("page", String(nextPage));
    const qs = query.toString();
    return qs ? `/documents/blog?${qs}` : "/documents/blog";
  };

  const hasFilters = Boolean(q || topic || tag);
  const activeTopicObj = topics.find((t) => t.slug === topic) ?? null;
  const showFeatured = page === 1 && !hasFilters && sort === "newest" && entries.length > 0;
  const featuredEntry = showFeatured ? entries[0] : null;
  const gridEntries = showFeatured ? entries.slice(1) : entries;

  const writeHref = user
    ? user.role === "admin"
      ? "/admin/blog/new"
      : "/account/blog/new"
    : "/login?next=%2Faccount%2Fblog%2Fnew";
  const manageHref = user?.role === "admin" ? "/admin/blog" : "/account/blog";

  return (
    <Container className="py-10 sm:py-14">
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-fg">
          ← {t(language, "blog.home")}
        </Link>
        {ready && user && (
          <Link href={manageHref} className="text-sm font-medium text-link underline-offset-4 hover:underline">
            {user.role === "admin" ? t(language, "blog.manage") : t(language, "blog.mine")}
          </Link>
        )}
      </div>

      {/* Editorial Masthead */}
      <header className="mt-6 flex flex-col gap-6 border-b border-line pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <Eyebrow>TheLiems Journal · Blog</Eyebrow>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            {t(language, "blog.title")}
          </h1>
          <p className="mt-3.5 font-serif text-lg leading-relaxed text-muted sm:text-xl">
            {t(language, "blog.subtitle")}
          </p>
        </div>

        {ready && (
          <div className="flex flex-wrap items-center gap-3">
            <Link href={writeHref} className={btnPrimary}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span>{user ? t(language, "blog.write") : t(language, "blog.loginWrite")}</span>
            </Link>
            {user?.role === "admin" && (
              <Link href="/admin/blog/topics" className={btnOutline}>
                {t(language, "blog.topics")}
              </Link>
            )}
          </div>
        )}
      </header>

      {!ready && (
        <p role="status" className="mt-6 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-fg">
          {t(language, "blog.locked")}
        </p>
      )}

      {/* Search & Sort Controls */}
      <section aria-label={t(language, "blog.search")} className="mt-7 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <form action="/documents/blog" className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row">
            {topic && <input type="hidden" name="topic" value={topic} />}
            {tag && <input type="hidden" name="tag" value={tag} />}
            {sort === "popular" && <input type="hidden" name="sort" value="popular" />}

            <div className="relative min-w-0 flex-1">
              <label htmlFor="blog-q" className="sr-only">{t(language, "blog.search")}</label>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                id="blog-q"
                name="q"
                defaultValue={q}
                maxLength={80}
                placeholder={t(language, "blog.searchPlaceholder")}
                className="w-full rounded-xl border border-line bg-bg py-2.5 pr-4 pl-10 text-sm text-fg placeholder:text-muted outline-none transition focus:border-gold sm:text-[15px]"
              />
            </div>

            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:opacity-90"
            >
              {t(language, "blog.searchAction")}
            </button>
          </form>

          {/* Sort Pills */}
          <div role="group" aria-label={t(language, "journey.sort")} className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-line bg-bg p-1 lg:self-auto">
            <Link
              href={buildHref({ sort: "newest", page: 1 })}
              aria-current={sort === "newest" ? "true" : undefined}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                sort === "newest" ? "bg-accent text-accent-fg shadow-xs" : "text-muted hover:text-fg"
              }`}
            >
              {t(language, "blog.newest")}
            </Link>
            <Link
              href={buildHref({ sort: "popular", page: 1 })}
              aria-current={sort === "popular" ? "true" : undefined}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                sort === "popular" ? "bg-accent text-accent-fg shadow-xs" : "text-muted hover:text-fg"
              }`}
            >
              {t(language, "blog.popular")}
            </Link>
          </div>
        </div>

        {/* Dynamic Blog Topics Chips (from DB blog_topics) */}
        {ready && topics.length > 0 && (
          <nav aria-label={t(language, "blog.topics")} className="mt-4 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
            <Chip href={buildHref({ topic: "", page: 1 })} active={!topic}>
              {t(language, "blog.allTopics")}
            </Chip>
            {topics.map((t) => (
              <Chip key={t.id} href={buildHref({ topic: t.slug, page: 1 })} active={topic === t.slug}>
                {t.name}
              </Chip>
            ))}
          </nav>
        )}
      </section>

      {/* Active Filter Status */}
      {hasFilters && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/80 bg-card/50 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-muted">
            <span>
              {t(language, "blog.found")} <strong className="font-semibold text-fg">{total}</strong> {t(language, "blog.posts")}
            </span>
            {activeTopicObj && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-xs font-medium text-link">
                Chủ đề: {activeTopicObj.name}
                <Link href={buildHref({ topic: "", page: 1 })} aria-label="Bỏ lọc chủ đề" className="hover:text-fg">×</Link>
              </span>
            )}
            {tag && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg">
                #{activeTag?.name ?? tag}
                <Link href={buildHref({ tag: "", page: 1 })} aria-label="Bỏ lọc thẻ" className="text-muted hover:text-fg">×</Link>
              </span>
            )}
            {q && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg">
                “{q}”
                <Link href={buildHref({ q: "", page: 1 })} aria-label="Xóa từ khóa tìm kiếm" className="text-muted hover:text-fg">×</Link>
              </span>
            )}
          </div>
          <Link href="/documents/blog" className="text-xs font-medium text-link underline-offset-4 hover:underline sm:text-sm">
            {t(language, "blog.clearFilters")}
          </Link>
        </div>
      )}

      {/* Blog Articles Feed */}
      <section aria-label="Danh sách bài viết Blog" className="mt-8">
        {entries.length > 0 ? (
          <div className="space-y-8">
            {featuredEntry && <BlogListItem entry={featuredEntry} featured />}
            {gridEntries.length > 0 && (
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {gridEntries.map((entry) => (
                  <BlogListItem key={entry.post.id} entry={entry} />
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-16 text-center">
            <div
              aria-hidden="true"
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-link"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight">
              {hasFilters ? "Không tìm thấy bài viết phù hợp" : "Chưa có bài viết Blog nào"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              {hasFilters
                ? "Hãy thử từ khóa khác, đổi chủ đề hoặc xóa bộ lọc để xem toàn bộ bài viết đã xuất bản."
                : "Các bài chia sẻ mới về du lịch, nấu ăn, đời sống, làm đẹp và sức khỏe sẽ xuất hiện tại đây sau khi được xuất bản."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {hasFilters ? (
                <Link href="/documents/blog" className={btnOutline}>
                  Xóa bộ lọc
                </Link>
              ) : (
                ready && (
                  <Link href={writeHref} className={btnPrimary}>
                    {user ? "Viết bài Blog đầu tiên" : "Đăng nhập để chia sẻ bài viết"}
                  </Link>
                )
              )}
            </div>
          </div>
        )}
      </section>

      <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        hrefFor={(n) => buildHref({ page: n })}
      />
    </Container>
  );
}
