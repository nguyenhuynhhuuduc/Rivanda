"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { blogId } from "@/lib/blog-policy";

export async function toggleBlogBookmarkAction(postId: string, slug: string): Promise<{ saved: boolean }> {
  const safeSlug = typeof slug === "string" ? slug.trim().slice(0, 140) : "";
  const backTo = safeSlug ? `/documents/blog/${encodeURIComponent(safeSlug)}` : "/documents/blog";
  const safeId = blogId(postId);

  const [{ getCurrentUser }, { toggleBookmark }, { getPublicBlog }] = await Promise.all([
    import("@/lib/auth"),
    import("@/lib/community"),
    import("@/lib/blog-read"),
  ]);

  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(backTo)}`);

  const record = safeSlug ? await getPublicBlog(safeSlug) : null;
  if (!record || record.post.id !== safeId) {
    return { saved: false };
  }

  const saved = await toggleBookmark(user.id, "post", safeId);
  revalidatePath(backTo);
  revalidatePath("/account/saved");
  return { saved };
}
