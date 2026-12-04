import Link from "next/link";
import { notFound } from "next/navigation";
import { inputCls } from "@/components/ui/kit";
import { AvatarPicker } from "@/components/account/AvatarPicker";
import { CoverPicker, ProfileSaveButton } from "@/components/account/CoverPicker";
import { requireUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";
import { ROLE_LABEL } from "@/lib/permissions";
import { getProfileSettings } from "@/lib/profile";
import { updateProfileAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chỉnh sửa hồ sơ" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireUser("/account");
  const [sp, profile] = await Promise.all([searchParams, getProfileSettings(user.id)]);
  if (!profile) notFound();
  const l = await getLanguage();
  const roleLabel = l === "en" ? (user.role === "admin" ? "Administrator" : "Member") : ROLE_LABEL[user.role];
  return <div className="max-w-3xl"><header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-link">Profile · Discovery</p><h2 className="mt-2 font-display text-3xl font-bold">{tr(l, "Chỉnh sửa hồ sơ", "Edit profile")}</h2><p className="mt-2 break-words text-sm text-muted">{user.email} · {roleLabel}</p></div><Link href={`/profile/${user.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm hover:bg-card">{tr(l, "Xem hồ sơ công khai →", "View public profile →")}</Link></header>{sp.ok && <p role="status" className="mt-5 rounded-xl border border-line bg-card p-4 text-sm">{sp.ok}</p>}{sp.error && <p role="alert" className="mt-5 rounded-xl border border-line bg-card p-4 text-sm text-danger">{sp.error}</p>}<form action={updateProfileAction} className="mt-6 space-y-6 rounded-2xl border border-line bg-surface p-4 sm:p-6"><input name="profileVersion" type="hidden" value={profile.version}/><CoverPicker key={`cover-${profile.version}`} currentUrl={profile.coverUrl} enabled={profile.coverSupported}/><div className="border-t border-line pt-6"><AvatarPicker key={profile.avatarUrl ?? "default-avatar"} name={[profile.lastName, profile.firstName].filter(Boolean).join(" ")} currentUrl={profile.avatarUrl}/></div><p className="rounded-xl bg-card p-4 text-xs leading-6 text-muted">{tr(l, "Tên, giới thiệu, avatar và ảnh bìa được hiển thị trên Profile công khai. Email tài khoản không hiển thị trên Profile.", "Your name, bio, avatar and cover are shown on your public profile. Your account email is not displayed there.")}</p><div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="lastName" className="mb-2 block text-sm font-medium">{tr(l, "Họ", "Last name")}</label><input id="lastName" name="lastName" defaultValue={profile.lastName} maxLength={60} className={inputCls}/></div><div><label htmlFor="firstName" className="mb-2 block text-sm font-medium">{tr(l, "Tên", "First name")}</label><input id="firstName" name="firstName" defaultValue={profile.firstName} required maxLength={60} className={inputCls}/></div></div><div><label htmlFor="bio" className="mb-2 block text-sm font-medium">{tr(l, "Giới thiệu ngắn", "Short bio")}</label><textarea id="bio" name="bio" defaultValue={profile.bio ?? ""} rows={4} maxLength={500} className={inputCls}/></div><div className="flex flex-wrap items-start justify-between gap-4"><ProfileSaveButton/><Link href="/account/discovery" className="inline-flex min-h-11 items-center text-sm text-link">{tr(l, "Quản lý bài Discovery →", "Manage Discovery posts →")}</Link></div></form></div>;
}
