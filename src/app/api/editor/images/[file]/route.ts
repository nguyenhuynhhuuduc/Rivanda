import { readFile } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import {
  EDITOR_IMAGE_DIR,
  EDITOR_IMAGE_NAME_RE,
  editorImageAccess,
} from "@/lib/editor-images";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ file: string }> }
) {
  const { file } = await ctx.params;
  if (!EDITOR_IMAGE_NAME_RE.test(file)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const access = await editorImageAccess(file, await getCurrentUser());
    if (!access.allowed) {
      return new Response("Not found", { status: 404 });
    }
    const data = await readFile(path.join(/*turbopackIgnore: true*/ EDITOR_IMAGE_DIR, file));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": access.isPublic ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
