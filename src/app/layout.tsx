import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getHomeSettings } from "@/lib/settings";
import { appUrl } from "@/lib/oauth";
import { MiniChatProvider } from "@/components/messages/MiniChatProvider";
import { TheLiemsAiWidget } from "@/components/ai/TheLiemsAiWidget";
import { t } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n-server";
import logo from "../../picture-title/logo-web.png";
import "./fonts.css";
import "./globals.css";

// Metadata/settings dùng runtime env và DB; không đóng băng giá trị fallback khi Docker build không có DB.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getHomeSettings();
  return {
    metadataBase: new URL(appUrl()),
    title: { default: s.siteName, template: `%s | ${s.siteName}` },
    description: s.heroSubtitle,
    icons: { icon: logo.src, apple: logo.src },
    openGraph: { siteName: s.siteName, type: "website", locale: "vi_VN" },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, language] = await Promise.all([getCurrentUser().catch(() => null), getLanguage()]);
  return (
    <html lang={language} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('personal-site-theme');document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}})()` }} /></head>
      <body>
        <a href="#main-content" className="skip-link">{t(language, "skip")}</a>
        <MiniChatProvider currentUserId={user?.id ?? null}>{children}<TheLiemsAiWidget /></MiniChatProvider>
      </body>
    </html>
  );
}
