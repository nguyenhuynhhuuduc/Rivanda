import Link from "next/link";
import { Avatar } from "@/components/ui/kit";
import type { BlogListEntry } from "@/lib/blog-list";
import { formatDate } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export async function BlogListItem({ entry, featured = false }: { entry: BlogListEntry; featured?: boolean }) {
  const { post, authorId, authorName, authorAvatar, topic } = entry;
  const published = post.publishedAt ?? post.createdAt;
  const authorLabel = authorName || "Thành viên TheLiems";
  const postHref = `/documents/blog/${post.slug}`;
  const l = await getLanguage();

  const coverBlock = post.coverFile ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/uploads/${post.coverFile}`}
      alt={post.title}
      loading={featured ? "eager" : "lazy"}
      width={featured ? 760 : 520}
      height={featured ? 475 : 325}
      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
    />
  ) : (
    <div
      aria-hidden="true"
      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-navy/10 via-card to-gold/15 px-6 text-center"
    >
      <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-link">TheLiems</span>
      <span className="font-display text-2xl font-semibold tracking-tight text-fg/75">
        {topic?.name || "Blog"}
      </span>
    </div>
  );

  const authorBlock = authorId ? (
    <Link
      href={`/profile/${authorId}`}
      className="flex min-w-0 items-center gap-2.5 text-fg/90 transition hover:text-link"
    >
      <Avatar name={authorLabel} url={authorAvatar} size={featured ? 32 : 28} />
      <span className="truncate font-medium">{authorLabel}</span>
    </Link>
  ) : (
    <span className="flex min-w-0 items-center gap-2.5 text-fg/90">
      <Avatar name={authorLabel} url={authorAvatar} size={featured ? 32 : 28} />
      <span className="truncate font-medium">{authorLabel}</span>
    </span>
  );

  if (featured) {
    return (
      <article className="group grid overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:border-gold/50 hover:shadow-md lg:grid-cols-[1.15fr_1fr] motion-reduce:transition-none">
        <Link href={postHref} className="block aspect-[16/10] w-full overflow-hidden bg-card lg:aspect-auto lg:min-h-[340px]">
          {coverBlock}
        </Link>
        <div className="flex min-w-0 flex-col justify-between p-6 sm:p-8 lg:p-9">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-accent-fg">
                {tr(l,"Nổi bật","Featured")}
              </span>
              {topic ? (
                <Link
                  href={`/documents/blog?topic=${encodeURIComponent(topic.slug)}`}
                  className="rounded-full border border-gold/40 bg-gold/10 px-3 py-0.5 text-xs font-medium text-link transition hover:border-gold/70 hover:bg-gold/15"
                >
                  {topic.name}
                </Link>
              ) : (
                <span className="rounded-full border border-line px-3 py-0.5 text-xs text-muted">{tr(l,"Chưa phân loại","Uncategorized")}</span>
              )}
            </div>

            <h2 className="mt-4 font-display text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
              <Link href={postHref} className="break-words transition hover:text-link">
                {post.title}
              </Link>
            </h2>

            <p className="mt-3.5 line-clamp-3 break-words font-serif text-base leading-relaxed text-muted sm:text-lg">
              {post.summary || tr(l,"Khám phá bài viết chi tiết trên TheLiems Blog.","Explore the full story on TheLiems Blog.")}
            </p>

            {post.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {post.tags.slice(0, 4).map((tag) => (
                  <Link
                    key={tag.id}
                    href={`/documents/blog?tag=${encodeURIComponent(tag.slug)}`}
                    className="rounded-full border border-line/80 bg-bg px-2.5 py-0.5 text-xs text-muted transition hover:border-gold/50 hover:text-fg"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line/80 pt-5 text-xs text-muted">
            <div className="min-w-0 max-w-full">{authorBlock}</div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <time dateTime={new Date(published).toISOString()}>{formatDate(published)}</time>
              <span aria-hidden="true">·</span>
              <span>{post.readMinutes} {tr(l,"phút đọc","min read")}</span>
              <span aria-hidden="true">·</span>
              <span>{post.viewCount.toLocaleString(l === "vi" ? "vi-VN" : "en-US")} {tr(l,"lượt xem","views")}</span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <li className="flex">
      <article className="group flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xs transition hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        <Link href={postHref} className="block aspect-[16/10] w-full overflow-hidden bg-card">
          {coverBlock}
        </Link>

        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {topic ? (
              <Link
                href={`/documents/blog?topic=${encodeURIComponent(topic.slug)}`}
                className="rounded-full border border-gold/35 bg-gold/10 px-2.5 py-0.5 text-xs font-medium text-link transition hover:border-gold/65 hover:bg-gold/15"
              >
                {topic.name}
              </Link>
            ) : (
              <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{tr(l,"Chưa phân loại","Uncategorized")}</span>
            )}
            <span className="text-xs text-muted">{post.readMinutes} {tr(l,"phút đọc","min read")}</span>
          </div>

          <div className="mb-4 flex-1">
            <h2 className="mt-3 font-display text-xl font-bold leading-snug tracking-tight">
              <Link href={postHref} className="break-words transition hover:text-link">
                {post.title}
              </Link>
            </h2>

            <p className="mt-2.5 line-clamp-3 break-words text-sm leading-relaxed text-muted">
              {post.summary || tr(l,"Bài viết chưa có mô tả ngắn.","This post has no short description yet.")}
            </p>

            {post.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {post.tags.slice(0, 3).map((tag) => (
                  <Link
                    key={tag.id}
                    href={`/documents/blog?tag=${encodeURIComponent(tag.slug)}`}
                    className="rounded-full border border-line/80 bg-bg px-2.5 py-0.5 text-[11px] text-muted transition hover:border-gold/50 hover:text-fg"
                  >
                    #{tag.name}
                  </Link>
                ))}
                {post.tags.length > 3 && (
                  <span className="px-1 py-0.5 text-[11px] text-muted">+{post.tags.length - 3}</span>
                )}
              </div>
            )}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4 text-xs text-muted">
            <div className="min-w-0 max-w-[60%]">{authorBlock}</div>
            <div className="flex shrink-0 items-center gap-1.5">
              <time dateTime={new Date(published).toISOString()}>{formatDate(published)}</time>
              <span aria-hidden="true">·</span>
              <span>{post.viewCount.toLocaleString(l === "vi" ? "vi-VN" : "en-US")} {tr(l,"lượt xem","views")}</span>
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}
