import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotForm } from "@/components/auth/ForgotForm";
import { linkCls } from "@/components/auth/styles";
import { errorMessage } from "../error-messages";
import { getHomeSettings } from "@/lib/settings";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quên mật khẩu" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const [s, language] = await Promise.all([getHomeSettings(), getLanguage()]);
  return (
    <AuthShell siteName={s.siteName} image={s.heroImage} tagline={s.heroTitle}>
      <h1 className="font-display text-4xl font-bold tracking-tight">{t(language, "auth.forgotTitle")}</h1>
      {sp.sent ? (
        <p role="status" className="mt-6 leading-relaxed text-muted">
          {t(language, "auth.forgotSent")}
        </p>
      ) : (
        <>
          <p className="mb-8 mt-3 text-sm text-muted">{t(language, "auth.forgotIntro")}</p>
          {sp.error && <p role="alert" className="mb-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">{errorMessage(sp.error) ?? "Không thể xử lý yêu cầu lúc này."}</p>}
          <ForgotForm language={language} />
        </>
      )}
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className={linkCls}>{t(language, "auth.backLogin")}</Link>
      </p>
    </AuthShell>
  );
}
