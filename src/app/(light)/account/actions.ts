"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createSession, destroySession, getCurrentSessionId, requireUser } from "@/lib/auth";
import { withAuthLock } from "@/lib/auth-lock";
import { logActivity } from "@/lib/activity";
import { createCollection, deleteCollection, removeFromCollection, updateCollection } from "@/lib/community";
import { createPhoto, deletePhoto, getPhoto } from "@/lib/discovery";
import { can } from "@/lib/permissions";
import { hashPassword, verifyPassword } from "@/lib/password";
import { deleteImageSet, saveProfileImage, saveImageSet, UploadError } from "@/lib/uploads";
import { findUserById, setPasswordHash, unlinkOAuthIdentity } from "@/lib/users";
import { authPersistenceEnabled, reservePersistentRateLimit } from "@/lib/auth-persistence";
import { resolveClientIp } from "@/lib/client-ip";
import { saveProfileDetails } from "@/lib/profile";
import { CommunityError } from "@/lib/discovery-community/model";
import { setPhotoTags, parseTagList } from "@/lib/tags";
import { consumeReauthGrant, revokeAllSessions, revokeSessionDigest, sessionRegistryEnabled, REAUTH_COOKIE } from "@/lib/session-registry";
import type { Provider } from "@/lib/oauth";

const clip = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n);
const to = (path: string, key: "ok" | "error", msg: string): never => redirect(`${path}?${key}=${encodeURIComponent(msg)}`);

// ===== Hồ sơ =====
export async function updateProfileAction(fd: FormData): Promise<void> {
  const user = await requireUser("/account");
  try {
    const value=(key:string)=>{const v=fd.get(key);if(typeof v!=="string")throw new CommunityError("Thông tin hồ sơ không hợp lệ.");return v;};
    const avatar=fd.get("avatar"),cover=fd.get("cover");
    if((avatar&&!(avatar instanceof File))||(cover&&!(cover instanceof File)))throw new CommunityError("Ảnh tải lên không hợp lệ.");
    const hasAvatar=avatar instanceof File&&avatar.size>0,hasCover=cover instanceof File&&cover.size>0;
    await saveProfileDetails(user.id,{firstName:value("firstName"),lastName:value("lastName"),bio:value("bio"),version:value("profileVersion"),coverChange:hasCover||fd.get("removeCover")==="on"},async()=>({
      avatarUrl:hasAvatar?`/uploads/${await saveProfileImage(avatar as File,"avatar")}`:fd.get("removeAvatar")==="on"?null:undefined,
      coverFile:hasCover?await saveProfileImage(cover as File,"cover"):fd.get("removeCover")==="on"?null:undefined,
    }));
  } catch(error) { to("/account","error",error instanceof CommunityError||error instanceof UploadError?error.message:"Chưa lưu được hồ sơ. Hãy thử lại."); }
  revalidatePath("/", "layout");
  to("/account", "ok", "Đã lưu hồ sơ.");
}

// ===== Bảo mật =====
export async function changePasswordAction(fd: FormData): Promise<void> {
  const user = await requireUser("/account/security");
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 8 || next.length > 128) to("/account/security", "error", "Mật khẩu mới cần từ 8 đến 128 ký tự.");
  if (next !== String(fd.get("confirm") ?? "")) to("/account/security", "error", "Hai mật khẩu mới chưa khớp.");

  if (authPersistenceEnabled()) {
    const ip = resolveClientIp(await headers());
    const limit = await reservePersistentRateLimit([
      { operation: "change-account", key: user.id, limit: 5, windowSeconds: 900 },
      { operation: "change-ip", key: ip || "unknown", limit: 10, windowSeconds: 900 },
    ]);
    if (!limit.ok) to("/account/security", "error", "Bạn đã thử đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau.");
  }

  await withAuthLock(`password:${user.id}`, async () => {
    // Re-read inside the per-account lock so two concurrent changes cannot
    // both succeed against the same old credential.
    const db = await findUserById(user.id);
    if (!db) { to("/account/security", "error", "Tài khoản không còn khả dụng."); return; }
    if (db.passwordHash) {
      if (!(await verifyPassword(current, db.passwordHash))) to("/account/security", "error", "Mật khẩu hiện tại chưa đúng.");
    } else {
      if (!sessionRegistryEnabled()) to("/account/security", "error", "Cần xác thực lại bằng OAuth trước khi đặt mật khẩu.");
      const grant = (await cookies()).get(REAUTH_COOKIE)?.value;
      const sid = await getCurrentSessionId();
      if (!grant || !sid || !(await consumeReauthGrant(grant, user.id, sid, "password_initialize"))) to("/account/security", "error", "Hãy xác thực lại bằng Google/Facebook trước khi đặt mật khẩu.");
      (await cookies()).delete(REAUTH_COOKIE);
    }
    const nextHash = await hashPassword(next);
    const updated = await setPasswordHash(user.id, nextHash, db?.passwordHash);
    if (updated === false) to("/account/security", "error", "Mật khẩu vừa thay đổi ở phiên khác. Hãy đăng nhập lại rồi thử lại.");
    await logActivity({ userId: user.id, action: "password.change" });
    try {
      await createSession(user.id, nextHash, "password");
    } catch {
      // The credential update is committed; the old JWT is invalid now. Tell
      // the user to authenticate again instead of pretending the session won.
      to("/account/security", "error", "Mật khẩu đã được cập nhật. Hãy đăng nhập lại để tiếp tục.");
    }
  });
  to("/account/security", "ok", "Đã đổi mật khẩu.");
}

export async function revokeSessionAction(digest: string): Promise<void> {
  const user = await requireUser("/account/security");
  if (!sessionRegistryEnabled()) to("/account/security", "error", "Quản lý phiên chưa được bật trên môi trường này.");
  if (!/^[a-f0-9]{64}$/i.test(digest)) to("/account/security", "error", "Phiên không hợp lệ.");
  await revokeSessionDigest(digest, user.id, "user_revoked");
  revalidatePath("/account/security");
  to("/account/security", "ok", "Đã đăng xuất phiên đã chọn.");
}

export async function revokeOtherSessionsAction(): Promise<void> {
  const user = await requireUser("/account/security");
  const current = await getCurrentSessionId();
  if (!sessionRegistryEnabled() || !current) { to("/account/security", "error", "Quản lý phiên chưa được bật trên môi trường này."); return; }
  await revokeAllSessions(user.id, "all_other_sessions_revoked", current);
  await logActivity({ userId: user.id, action: "security.sessions.revoke_others" });
  revalidatePath("/account/security");
  to("/account/security", "ok", "Đã đăng xuất các thiết bị khác.");
}

export async function revokeAllSessionsAction(): Promise<void> {
  const user = await requireUser("/account/security");
  if (!sessionRegistryEnabled()) to("/account/security", "error", "Quản lý phiên chưa được bật trên môi trường này.");
  await revokeAllSessions(user.id, "all_sessions_revoked");
  await logActivity({ userId: user.id, action: "security.sessions.revoke_all" });
  await destroySession();
  to("/login?next=/account/security", "ok", "Đã đăng xuất tất cả thiết bị.");
}

export async function unlinkOAuthAction(provider: Provider, fd: FormData): Promise<void> {
  const user = await requireUser("/account/security");
  if (provider !== "google" && provider !== "facebook") to("/account/security", "error", "Nhà cung cấp không hợp lệ.");
  const db = await findUserById(user.id);
  if (!db) { to("/account/security", "error", "Tài khoản không còn khả dụng."); return; }
  if (db.passwordHash) {
    if (!(await verifyPassword(String(fd.get("current") ?? ""), db.passwordHash))) to("/account/security", "error", "Cần nhập đúng mật khẩu hiện tại để hủy liên kết.");
  } else {
    if (!sessionRegistryEnabled()) to("/account/security", "error", "Cần bật Session Registry để xác thực lại OAuth.");
    const grant = (await cookies()).get(REAUTH_COOKIE)?.value;
    const sid = await getCurrentSessionId();
    if (!grant || !sid || !(await consumeReauthGrant(grant, user.id, sid, "oauth_unlink"))) to("/account/security", "error", "Hãy xác thực lại với nhà cung cấp trước khi hủy liên kết.");
    (await cookies()).delete(REAUTH_COOKIE);
  }
  const result = await unlinkOAuthIdentity(user.id, provider);
  if (!result.ok) to("/account/security", "error", result.reason === "last_method" ? "Không thể hủy phương thức đăng nhập cuối cùng." : "Không thể hủy liên kết phương thức này.");
  await logActivity({ userId: user.id, action: "security.oauth_unlinked", detail: provider });
  revalidatePath("/account/security");
  to("/account/security", "ok", "Đã hủy liên kết.");
}

// ===== Bộ sưu tập =====
export async function createCollectionAction(fd: FormData): Promise<void> {
  const user = await requireUser("/account/collections");
  const name = clip(fd, "name", 80);
  if (!name) to("/account/collections", "error", "Hãy đặt tên bộ sưu tập.");
  await createCollection(user.id, name);
  revalidatePath("/account/collections");
  to("/account/collections", "ok", "Đã tạo bộ sưu tập.");
}

export async function updateCollectionAction(id: string, fd: FormData): Promise<void> {
  const user = await requireUser(`/account/collections/${id}`);
  const name = clip(fd, "name", 80);
  if (!name) to(`/account/collections/${id}`, "error", "Tên không được để trống.");
  await updateCollection(id, user.id, name, fd.get("isPublic") === "on");
  revalidatePath(`/account/collections/${id}`);
  to(`/account/collections/${id}`, "ok", "Đã lưu.");
}

export async function deleteCollectionAction(id: string): Promise<void> {
  const user = await requireUser("/account/collections");
  await deleteCollection(id, user.id);
  to("/account/collections", "ok", "Đã xóa bộ sưu tập.");
}

export async function removeFromCollectionAction(collectionId: string, photoId: string): Promise<void> {
  const user = await requireUser(`/account/collections/${collectionId}`);
  await removeFromCollection(collectionId, user.id, photoId);
  revalidatePath(`/account/collections/${collectionId}`);
}

// ===== Gửi ảnh (cộng tác viên) =====
export async function submitPhotoAction(fd: FormData): Promise<void> {
  const user = await requireUser("/account/content");
  if (!can(user.role, "content.submit")) to("/account/content", "error", "Tài khoản của bạn chưa được phép gửi nội dung.");

  const files = fd.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) to("/account/content", "error", "Hãy chọn ít nhất một ảnh.");
  if (files.length > 10) to("/account/content", "error", "Mỗi lần gửi tối đa 10 ảnh.");
  if (fd.get("rights") !== "on") to("/account/content", "error", "Hãy xác nhận bạn có quyền sử dụng các ảnh này.");

  let ok = 0;
  const errors: string[] = [];
  for (const file of files) {
    try {
      const img = await saveImageSet(file, 8 * 1024 * 1024);
      const id = await createPhoto({
        tripId: null, uploaderId: user.id, imageFile: img.file, thumbFile: img.thumb, mediumFile: img.medium,
        width: img.width, height: img.height, title: clip(fd, "title", 160) || null,
        caption: clip(fd, "caption", 500) || null, locationName: clip(fd, "locationName", 160) || null,
        takenAt: null, allowDownload: false, status: "pending", // luôn chờ duyệt, không tự đăng
      });
      await setPhotoTags(id, parseTagList(clip(fd, "tags", 200)));
      ok++;
    } catch (err) {
      errors.push(`${file.name}: ${err instanceof UploadError ? err.message : "không lưu được"}`);
    }
  }
  await logActivity({ userId: user.id, action: "photo.submit", detail: `${ok} ảnh` });
  revalidatePath("/account/content");
  if (errors.length) to("/account/content", "error", `Đã gửi ${ok} ảnh. Lỗi: ${errors.join("; ")}`);
  to("/account/content", "ok", `Đã gửi ${ok} ảnh, đang chờ kiểm duyệt.`);
}

export async function deleteOwnPhotoAction(photoId: string): Promise<void> {
  const user = await requireUser("/account/content");
  const photo = await getPhoto(photoId);
  if (!photo || photo.uploaderId !== user.id) return; // chỉ xóa ảnh của chính mình
  const files = await deletePhoto(photoId);
  await deleteImageSet(...files);
  await logActivity({ userId: user.id, action: "photo.delete.own", targetType: "photo", targetId: photoId });
  revalidatePath("/account/content");
  revalidatePath("/journeystory", "layout");
}
