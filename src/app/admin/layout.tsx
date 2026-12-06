import Link from "next/link";
import { logoutAction } from "@/app/(auth)/actions";
import { AdminNav, type NavItem } from "@/components/admin/AdminNav";
import { getCurrentUser } from "@/lib/auth";
import { countOpenReports } from "@/lib/community";
import { countPhotosByStatus } from "@/lib/discovery";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteLogo } from "@/components/SiteLogo";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/site/LanguageSwitcher";

// Layout riêng cho khu quản trị: rõ ràng, nhiều thông tin. Menu hiện theo quyền của vai trò.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const [language] = await Promise.all([getLanguage()]);
  const staff = !!user && can(user.role, "admin.access");

  let items: NavItem[] = [];
  if (user && staff) {
    const [pending, reports] = await Promise.all([countPhotosByStatus("pending").catch(() => 0), countOpenReports().catch(() => 0)]);
    const r = user.role;
    items = [
      { href: "/admin", label: t(language, "admin.overview"), exact: true },
      ...(can(r, "settings.manage") ? [{ href: "/admin/home", label: t(language, "admin.home") }] : []),
      ...(can(r, "moderation.review") ? [{ href: "/admin/moderation", label: t(language, "admin.moderation"), badge: pending }] : []),
      ...(can(r, "report.handle") ? [{ href: "/admin/reports", label: t(language, "admin.reports"), badge: reports }] : []),
      ...(can(r, "report.handle") ? [{ href: "/admin/stranger-chat", label: "Stranger Chat" }] : []),
      ...(can(r, "comment.moderate") ? [{ href: "/admin/comments", label: t(language, "admin.comments") }] : []),
      ...(can(r, "content.manage")
        ? [
            { href: "/admin/photos", label: t(language, "admin.photos") },
            { href: "/admin/trips", label: t(language, "admin.trips") },
            { href: "/admin/albums", label: t(language, "admin.albums") },
            { href: "/admin/status", label: t(language, "admin.status") },
            { href: "/admin/posts", label: t(language, "admin.posts") },
            { href: "/admin/blog", label: t(language, "admin.blog") },
            { href: "/admin/blog/topics", label: t(language, "admin.topics") },
            { href: "/admin/discovery", label: t(language, "admin.discovery") },
            { href: "/admin/documents", label: t(language, "admin.documents") },
            { href: "/admin/waitlist", label: t(language, "admin.waitlist") },
          ]
        : []),
      ...(can(r, "users.manage") ? [{ href: "/admin/users", label: t(language, "admin.users") }] : []),
      ...(can(r, "settings.manage") ? [{ href: "/admin/ai", label: "TheLiems AI" }] : []),
      ...(can(r, "logs.view") ? [{ href: "/admin/logs", label: t(language, "admin.logs") }] : []),
    ];
  }

  return (
    <div className="admin-background min-h-screen font-sans text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-3"><SiteLogo name={language === "en" ? "Admin" : "Trang quản trị"} /><span className="font-display text-lg font-bold">{language === "en" ? "Admin" : "Quản trị"}<span className="hidden font-sans text-xs font-normal text-muted sm:block">Personal workspace</span></span></Link>
          <div className="flex items-center gap-3"><LanguageSwitcher language={language} /><ThemeToggle />
          {user && staff && (
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="hidden max-w-52 truncate text-muted md:inline">{user.displayName} · {ROLE_LABEL[user.role]}</span>
              <Link href="/" target="_blank" rel="noopener noreferrer" className="text-muted hover:text-fg">{t(language, "admin.viewSite")}</Link>
              <form action={logoutAction}>
                <button className="rounded-lg border border-line px-3 py-1.5 hover:bg-card">Đăng xuất</button>
              </form>
            </div>
          )}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl gap-7 px-4 py-6 sm:px-6 sm:py-8 lg:grid lg:grid-cols-[210px_minmax(0,1fr)]">
        {items.length > 0 && <aside className="mb-6 lg:mb-0"><div className="glass-panel rounded-2xl p-3 lg:sticky lg:top-28"><p className="mb-4 hidden px-3 pt-2 text-[10px] font-semibold uppercase tracking-[.2em] text-muted lg:block">{t(language, "admin.nav")}</p><AdminNav items={items} /><div className="mt-5 hidden border-t border-line px-3 pt-4 text-xs text-muted lg:block">{t(language, "admin.workspace")}<br /><span className="mt-1 block text-link">{t(language, "admin.workspaceSub")}</span></div></div></aside>}
        <main id="main-content" className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
