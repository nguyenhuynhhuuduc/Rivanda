import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import {
  deleteFounderAvatarFile,
  founderAvatarUrl,
  FounderProfileError,
  saveFounderAvatar,
  updateFounderProfile,
} from "@/lib/founder-profile";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Bạn cần đăng nhập với tài khoản quản trị." }, { status: 401 });
  }
  if (!can(user.role, "content.manage")) {
    return NextResponse.json({ error: "Chỉ quản trị viên mới có quyền chỉnh sửa thẻ Founder." }, { status: 403 });
  }

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const rawName = fd.get("displayName");
  const removeAvatar = String(fd.get("removeAvatar") ?? "") === "1";
  const rawAvatar = fd.get("avatar");

  let uploadedFile: string | null = null;
  try {
    if (rawAvatar instanceof File && rawAvatar.size > 0) {
      uploadedFile = await saveFounderAvatar(rawAvatar);
    }

    const updated = await updateFounderProfile({
      displayName: typeof rawName === "string" ? rawName : undefined,
      newAvatarFile: uploadedFile,
      removeAvatar: !uploadedFile && removeAvatar,
    });

    revalidatePath("/FounderTheLiems");
    return NextResponse.json({
      displayName: updated.displayName,
      avatarUrl: founderAvatarUrl(updated.avatarFile),
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    if (uploadedFile) {
      await deleteFounderAvatarFile(uploadedFile);
    }
    const msg = err instanceof FounderProfileError ? err.message : "Không thể cập nhật thông tin thẻ Founder.";
    const status = err instanceof FounderProfileError ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
