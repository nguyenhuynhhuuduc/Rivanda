import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { blogFoundationReady } from "@/lib/blog-read";
import { can } from "@/lib/permissions";
import {
  checkEditorImageRateLimit,
  EditorImageError,
  saveEditorImage,
  type EditorImageScope,
} from "@/lib/editor-images";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn cần đăng nhập để tải ảnh lên." }, { status: 401 });
  }

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Dữ liệu tải ảnh không hợp lệ." }, { status: 400 });
  }

  const rawScope = String(fd.get("scope") ?? "blog").trim();
  const scope: EditorImageScope = rawScope === "post" ? "post" : "blog";

  if (scope === "post" && !can(user.role, "content.manage")) {
    return NextResponse.json({ error: "Chỉ quản trị viên mới được tải ảnh cho Bài viết." }, { status: 403 });
  }
  if (scope === "blog" && !can(user.role, "content.manage") && !(await blogFoundationReady())) {
    return NextResponse.json({ error: "Tính năng Blog chưa sẵn sàng." }, { status: 503 });
  }

  const file = fd.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Vui lòng chọn một tệp ảnh hợp lệ." }, { status: 400 });
  }

  try {
    checkEditorImageRateLimit(user.id, user.role);
    const saved = await saveEditorImage(file, { uploaderId: user.id, scope });
    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    const msg = err instanceof EditorImageError ? err.message : "Không thể tải ảnh lên. Hãy thử lại.";
    const status = err instanceof EditorImageError ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
