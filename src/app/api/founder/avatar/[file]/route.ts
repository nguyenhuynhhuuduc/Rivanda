import { readFile } from "fs/promises";
import path from "path";
import {
  FOUNDER_AVATAR_RE,
  FOUNDER_DIR,
  getFounderProfile,
} from "@/lib/founder-profile";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ file: string }> }
) {
  const { file } = await ctx.params;
  if (!FOUNDER_AVATAR_RE.test(file)) {
    return new Response("Not found", { status: 404 });
  }

  const profile = await getFounderProfile();
  if (profile.avatarFile !== file) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const data = await readFile(path.join(/*turbopackIgnore: true*/ FOUNDER_DIR, file));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
