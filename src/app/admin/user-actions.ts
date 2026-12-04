"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { setUserActive } from "@/lib/admin-stats";
import { requirePermission } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/permissions";
import { deleteMemberAccount, removeDeletedMemberFiles, setUserRole } from "@/lib/users";

export async function setUserActiveAction(id: string, active: boolean): Promise<void> {
  const me = await requirePermission("users.manage");
  if (me.id === id) return; // không tự khóa chính mình
  await setUserActive(id, active);
  await logActivity({ userId: me.id, action: active ? "user.unlock" : "user.lock", targetType: "user", targetId: id });
  revalidatePath("/admin/users");
}

export async function setUserRoleAction(id: string, fd: FormData): Promise<void> {
  const me = await requirePermission("users.manage");
  const role = String(fd.get("role") ?? "") as Role;
  if (me.id === id || !ROLES.includes(role)) return; // không tự đổi quyền của mình (tránh mất quyền admin)
  await setUserRole(id, role);
  await logActivity({ userId: me.id, action: "user.role", targetType: "user", targetId: id, detail: role });
  revalidatePath("/admin/users");
}

export async function deleteMemberAction(fd: FormData): Promise<void> {
  const me = await requirePermission("users.manage");
  const id = String(fd.get("id") ?? "");
  if (String(fd.get("confirmation") ?? "") !== "DELETE") return;
  if (id === me.id) return;
  const result = await deleteMemberAccount(id, me.id);
  // Database commit is authoritative. Files are removed only after commit and
  // only when their generated names were collected from the deleted account.
  await removeDeletedMemberFiles(result.files);
  await logActivity({
    userId: me.id,
    action: "user.delete",
    targetType: "user",
    targetId: id,
    detail: `member_deleted rows=${result.deletedRows}`,
  });
  revalidatePath("/admin/users");
}
