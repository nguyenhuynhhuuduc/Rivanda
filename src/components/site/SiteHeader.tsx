import { NotificationBell } from "@/components/discovery-community/NotificationBell";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { listUserConversations } from "@/lib/chat/store";
import { unreadCount } from "@/lib/notifications";
import { getHomeSettings } from "@/lib/settings";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteLogo } from "@/components/SiteLogo";
import { NavbarSearch } from "@/components/site/NavbarSearch";
import { PresenceHeartbeat } from "@/components/site/PresenceHeartbeat";
import { MessageNavIcon } from "@/components/messages/MessageNavIcon";
import { SiteNavLink } from "@/components/site/SiteNavLink";
import { LanguageSwitcher } from "@/components/site/LanguageSwitcher";
import { UserAvatarMenu } from "@/components/site/UserAvatarMenu";
import { t } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n-server";

export const NAV = [
  { href: "/journeystory", label: "JourneyStory" },
  { href: "/discovery", label: "Community" },
  { href: "/cyber-lab", label: "Cyber Lab" },
  { href: "/documents/blog", label: "Blog" },
  { href: "/shop", label: "Shop" },
  { href: "/about", label: "About" },
  { href: "/FounderTheLiems", label: "Founder" },
];

const link = "whitespace-nowrap text-sm text-muted transition hover:text-fg";

export async function SiteHeader() {
  const [s, user, language] = await Promise.all([getHomeSettings(), getCurrentUser(), getLanguage()]);
  const [unread, conversations] = user
    ? await Promise.all([unreadCount(user.id), listUserConversations(user.id).catch(() => [])])
    : [0, []];
  const unreadConversations = conversations.filter((conversation) => conversation.unreadCount > 0).length;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link href="/" aria-label={`${s.siteName} — ${t(language, "nav.home")}`} className="shrink-0"><SiteLogo name={s.siteName} /></Link>

        <nav aria-label={t(language, "nav.home")} className="hidden items-center gap-5 xl:flex">
          {NAV.map((n) => <SiteNavLink key={n.href} href={n.href} label={t(language, ({
            "/journeystory": "nav.journey", "/discovery": "nav.discovery", "/cyber-lab": "nav.cyber", "/documents/blog": "nav.blog", "/shop": "nav.shop", "/about": "nav.about", "/FounderTheLiems": "nav.founder",
          } as Record<string, Parameters<typeof t>[1]>)[n.href])} />)}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-3 xl:ml-0">
        <ThemeToggle />
        <LanguageSwitcher language={language} />
        {user&&<PresenceHeartbeat userId={user.id}/>}
        {user&&<MessageNavIcon key={`msg-${user.id}`} userId={user.id} initialUnread={unreadConversations} initialConversations={conversations}/>}
        {user&&<NotificationBell key={user.id} userId={user.id} unread={unread}/>}
        <NavbarSearch />
        <div className="hidden shrink-0 items-center gap-4 xl:flex">
          {user ? (
            <UserAvatarMenu user={user} language={language} />
          ) : (
            <>
              <Link href="/login" className={link}>{t(language, "nav.login")}</Link>
              <Link href="/register" className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90">{t(language, "nav.register")}</Link>
            </>
          )}
        </div>

        <details className="relative xl:hidden">
          <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-md hover:bg-card [&::-webkit-details-marker]:hidden">
            <span className="sr-only">{t(language, "nav.menu")}</span>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </summary>
          <div className="absolute right-0 top-12 w-56 rounded-lg border border-line bg-bg p-2 shadow-xl">
            {[...NAV, { href: "/search", label: "Tìm kiếm" }].map((n) => (
              <SiteNavLink key={n.href} href={n.href} label={n.href === "/search" ? t(language, "nav.search") : t(language, ({
                "/journeystory": "nav.journey", "/discovery": "nav.discovery", "/cyber-lab": "nav.cyber", "/documents/blog": "nav.blog", "/shop": "nav.shop", "/about": "nav.about", "/FounderTheLiems": "nav.founder",
              } as Record<string, Parameters<typeof t>[1]>)[n.href])} mobile />
            ))}
            <div className="my-1 h-px bg-line" />
            {user ? (
              <>
                <UserAvatarMenu user={user} language={language} />
                <Link href="/messages" className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.messages")}{unreadConversations ? ` (${unreadConversations})` : ""}</Link>
                <Link href="/account/notifications" className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.notifications")}{unread ? ` (${unread})` : ""}</Link>
              </>
            ) : (
              <>
                <Link href="/login" className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.login")}</Link>
                <Link href="/register" className="block rounded-md px-3 py-2.5 text-sm hover:bg-card">{t(language, "nav.register")}</Link>
              </>
            )}
          </div>
        </details>
        </div>
      </div>
    </header>
  );
}
