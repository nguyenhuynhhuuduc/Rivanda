import Link from "next/link";
import { Container } from "@/components/ui/kit";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { unreadCount } from "@/lib/notifications";
import { getLanguage } from "@/lib/i18n-server";
import { t, tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  // Each account page owns its exact safe return path. Keeping this shared
  // layout optional prevents a guest request for /account/security (or any
  // nested route) from being collapsed to /account before the page guard runs.
  const user = await getCurrentUser();
  if (!user) return children;
  const [unread, language] = await Promise.all([unreadCount(user.id), getLanguage()]);
  const items = [
    { href: "/account", label: t(language, "account.profile") },
    { href: "/account/blog", label: t(language, "account.myBlog") },
    { href: "/account/discovery", label: t(language, "account.myDiscovery") },
    { href: "/account/saved", label: t(language, "account.saved") },
    { href: "/account/collections", label: t(language, "account.collections") },
    { href: "/account/comments", label: t(language, "account.comments") },
    { href: "/account/notifications", label: unread ? `${t(language, "account.notifications")} (${unread})` : t(language, "account.notifications") },
    ...(can(user.role, "content.submit") ? [{ href: "/account/content", label: t(language, "account.content") }] : []),
    { href: "/account/privacy", label: tr(language, "Quyền riêng tư", "Privacy") },
    { href: "/account/security", label: t(language, "account.security") },
  ];
  return (
    <Container className="py-12">
      <h1 className="mb-8 font-display text-4xl font-bold tracking-tight">{t(language, "account.title")}</h1>
      <div className="gap-10 md:grid md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label={t(language, "account.title")} className="mb-8 flex gap-1 overflow-x-auto md:mb-0 md:flex-col">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className="whitespace-nowrap rounded-md px-3 py-2 text-sm text-muted transition hover:bg-card hover:text-fg">{i.label}</Link>
          ))}
          <Link href={`/profile/${user.id}`} className="whitespace-nowrap rounded-md px-3 py-2 text-sm text-muted transition hover:bg-card hover:text-fg">{t(language, "account.publicProfile")}</Link>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
