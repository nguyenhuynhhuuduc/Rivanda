import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostArticle } from "@/components/site/PostArticle";
import { Avatar } from "@/components/ui/kit";
import { BlogBookmarkSlot } from "@/components/blog/BlogBookmarkSlot";
import { BlogShareButton } from "@/components/blog/BlogShareButton";
import { BlogRelatedPosts } from "@/components/blog/BlogRelatedPosts";
import { incrementViews } from "@/lib/posts";
import { getPublicBlog } from "@/lib/blog-read";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params, r = await getPublicBlog(slug), p = r?.post;
  return {
    title: p?.title ?? "Bài viết",
    description: p?.summary ?? undefined,
    openGraph: { title: p?.title, description: p?.summary ?? undefined },
    ...(p
      ? { alternates: { canonical: `/documents/blog/${encodeURIComponent(slug)}` } }
      : { robots: { index: false, follow: false } }),
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const record = await getPublicBlog(slug);
  if (!record) notFound();
  const { post, topic } = record;
  await incrementViews(post.id);
  const displayPost = { ...post, viewCount: (post.viewCount ?? 0) + 1 };

  const visibleTopic = topic && topic.isVisible && !topic.deletedAt ? topic : null;
  const authorLabel = record.authorName || "Thành viên TheLiems";
  const postSlug = post.slug ?? slug;

  const eyebrow = (
    <>
      <Link href="/documents/blog" className="text-xs font-medium uppercase tracking-[0.2em] text-muted transition hover:text-fg">
        Blog
      </Link>
      {visibleTopic && (
        <>
          <span aria-hidden="true" className="text-muted/60">/</span>
          <Link
            href={`/documents/blog?topic=${encodeURIComponent(visibleTopic.slug)}`}
            className="rounded-full border border-gold/40 bg-gold/10 px-3 py-0.5 text-xs font-medium text-link transition hover:border-gold/70 hover:bg-gold/15"
          >
            {visibleTopic.name}
          </Link>
        </>
      )}
    </>
  );

  const author = record.authorId ? (
    <Link href={`/profile/${record.authorId}`} className="group flex min-w-0 items-center gap-3">
      <Avatar name={authorLabel} url={record.authorAvatar} size={40} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-fg transition group-hover:text-link">{authorLabel}</p>
        <p className="text-xs text-muted">Tác giả</p>
      </div>
    </Link>
  ) : (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={authorLabel} url={record.authorAvatar} size={40} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-fg">{authorLabel}</p>
        <p className="text-xs text-muted">Tác giả</p>
      </div>
    </div>
  );

  const actions = (
    <>
      <Suspense
        fallback={
          <span className="inline-flex items-center rounded-full border border-line bg-surface px-4 py-2 text-sm text-muted">
            Lưu bài
          </span>
        }
      >
        <BlogBookmarkSlot postId={post.id} slug={postSlug} />
      </Suspense>
      <BlogShareButton title={post.title} />
    </>
  );

  return (
    <PostArticle
      post={displayPost}
      backHref="/documents/blog"
      backLabel="Quay lại Blog"
      eyebrow={eyebrow}
      author={author}
      actions={actions}
      tagHref={(tagSlug) => `/documents/blog?tag=${encodeURIComponent(tagSlug)}`}
    >
      <Suspense fallback={null}>
        <BlogRelatedPosts postId={post.id} topicId={visibleTopic?.id ?? null} />
      </Suspense>
    </PostArticle>
  );
}
