import Link from "next/link";
import { SocialIcons } from "@/components/SocialIcons";
import { btnOutline, btnPrimary, Container, PageHeading } from "@/components/ui/kit";
import { getHomeSettings } from "@/lib/settings";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Giới thiệu" };

export default async function AboutPage() {
  const [s, language] = await Promise.all([getHomeSettings(), getLanguage()]);
  return (
    <Container className="max-w-3xl py-16">
      <PageHeading eyebrow={t(language, "about.eyebrow")} title={s.siteName} subtitle={s.heroSubtitle} />
      <div className="space-y-5 text-lg leading-relaxed">
        {(s.aboutText || t(language, "about.fallback")).split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}
      </div>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Link href="/contact" className={btnPrimary}>{t(language, "about.contact")}</Link>
        <Link href="/discovery" className={btnOutline}>{t(language, "about.journey")}</Link>
        <SocialIcons instagramUrl={s.instagramUrl} xUrl={s.xUrl} facebookUrl={s.facebookUrl} />
      </div>
    </Container>
  );
}
