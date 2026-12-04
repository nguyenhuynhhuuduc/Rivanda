import Link from "next/link";
import { Avatar, SectionHeading } from "@/components/ui/kit";
import { formatDate } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export async function BlogRelatedPosts({
  postId,
  topicId,
}: {
  postId: string;
  topicId: string | null;
}) {
  const { relatedBlogEntries } = await import("@/lib/blog-read");
  const language = await getLanguage();
  const related = await relatedBlogEntries(postId, topicId, 3);
  if (!related.length) return null;

  return (
    <section aria-labelledby="related-blog-heading" className="mt-16 border-t border-line pt-12">
      <div id="related-blog-heading">
        <SectionHeading eyebrow={tr(language, "Đọc tiếp", "Continue reading")} title={tr(language, "Bài viết liên quan", "Related posts")} href="/documents/blog" linkLabel={tr(language, "Xem tất cả Blog", "View all Blog posts")} />
      </div>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {related.map((item) => {
          const { post, authorId, authorName, authorAvatar, topic } = item;
          const visibleTopic = topic && topic.isVisible && !topic.deletedAt ? topic : null;
          const published = post.publishedAt ?? post.createdAt;
          const authorLabel = authorName || "Thành viên TheLiems";

          return (
            <li key={post.id} className="flex">
              <article className="group flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <Link href={`/documents/blog/${post.slug}`} className="block overflow-hidden bg-card">
                  {post.coverFile ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/uploads/${post.coverFile}`}
                      alt={post.title}
                      loading="lazy"
                      width={480}
                      height={300}
                      className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex aspect-[16/10] w-full items-center justify-center bg-gradient-to-br from-navy/10 via-card to-gold/15"
                    >
                      <span className="font-display text-lg font-semibold tracking-wide text-muted/80">TheLiems Blog</span>
                    </div>
                  )}
                </Link>

                <div className="flex flex-1 flex-col p-5">
                  {visibleTopic && (
                    <Link
                      href={`/documents/blog?topic=${encodeURIComponent(visibleTopic.slug)}`}
                      className="mb-2.5 w-fit rounded-full border border-gold/35 bg-gold/10 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-link transition hover:border-gold/60 hover:bg-gold/15"
                    >
                      {visibleTopic.name}
                    </Link>
                  )}

                  <div className="mb-4 flex-1">
                    <h3 className="font-display text-lg font-bold leading-snug tracking-tight">
                      <Link href={`/documents/blog/${post.slug}`} className="break-words transition hover:text-link">
                        {post.title}
                      </Link>
                    </h3>

                    {post.summary && (
                      <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-muted">{post.summary}</p>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/70 pt-4 text-xs text-muted">
                    {authorId ? (
                      <Link href={`/profile/${authorId}`} className="flex min-w-0 items-center gap-2 hover:text-fg">
                        <Avatar name={authorLabel} url={authorAvatar} size={24} />
                        <span className="truncate font-medium text-fg/90">{authorLabel}</span>
                      </Link>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={authorLabel} url={authorAvatar} size={24} />
                        <span className="truncate">{authorLabel}</span>
                      </span>
                    )}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <time dateTime={new Date(published).toISOString()}>{formatDate(published)}</time>
                      <span aria-hidden="true">·</span>
                      <span>{post.readMinutes} {tr(language, "phút", "min")}</span>
                    </div>
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
