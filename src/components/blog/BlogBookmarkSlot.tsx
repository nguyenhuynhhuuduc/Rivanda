import { BlogBookmarkButton } from "./BlogBookmarkButton";

export async function BlogBookmarkSlot({ postId, slug }: { postId: string; slug: string }) {
  const [{ getCurrentUser }, { isBookmarked }] = await Promise.all([
    import("@/lib/auth"),
    import("@/lib/community"),
  ]);
  const user = await getCurrentUser();
  const saved = user ? await isBookmarked(user.id, "post", postId) : false;

  return (
    <BlogBookmarkButton
      postId={postId}
      slug={slug}
      initialSaved={saved}
      isLoggedIn={Boolean(user)}
    />
  );
}
