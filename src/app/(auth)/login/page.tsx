import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { SocialButtons } from "@/components/auth/SocialButtons";
import { getCurrentUser } from "@/lib/auth";
import { getHomeSettings } from "@/lib/settings";
import { safeNext } from "@/lib/url";
import { errorMessage } from "../error-messages";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Đăng nhập" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getCurrentUser()) redirect(next);
  const [s, language] = await Promise.all([getHomeSettings(), getLanguage()]);

  return (
    <AuthShell siteName={s.siteName} image={s.heroImage} tagline={s.heroTitle}>
      <h1 className="font-display text-4xl font-bold tracking-tight">{t(language, "auth.loginTitle")}</h1>
      <p className="mb-8 mt-3 text-sm text-muted">{t(language, "auth.loginIntro")}</p>
      {sp.reset && <p role="status" className="mb-4 text-sm text-success">{t(language, "auth.resetDone")}</p>}
      <LoginForm next={next} initialError={errorMessage(sp.error)} language={language} />
      <SocialButtons next={next} />
    </AuthShell>
  );
}
