import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getHomeSettings } from "@/lib/settings";
import { founderAvatarUrl, getFounderProfile } from "@/lib/founder-profile";
import { FounderInteractiveHero } from "@/components/founder/FounderInteractiveHero";
import { FounderMarquee } from "@/components/founder/FounderMarquee";
import { FounderSkills } from "@/components/founder/FounderSkills";
import { FounderContact } from "@/components/founder/FounderContact";
import styles from "@/components/founder/FounderPage.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getFounderProfile();
  return {
    title: `${profile.displayName} — Founder & Administrator`,
    description:
      "Trang giới thiệu Founder & Administrator: xây dựng, quản trị và phát triển các sản phẩm công nghệ; yêu thích Linux, nhiếp ảnh và khám phá công nghệ mới.",
    alternates: { canonical: "/FounderTheLiems" },
  };
}

export default async function FounderTheLiemsPage() {
  const [profile, settings, user] = await Promise.all([
    getFounderProfile(),
    getHomeSettings(),
    getCurrentUser(),
  ]);

  const isAdmin = Boolean(user && can(user.role, "content.manage"));
  const avatarUrl = founderAvatarUrl(profile.avatarFile);

  return (
    <div className={styles.pageWrap}>
      <FounderInteractiveHero
        initialDisplayName={profile.displayName}
        initialAvatarUrl={avatarUrl}
        siteName={settings.siteName}
        isAdmin={isAdmin}
      />
      <FounderMarquee />
      <FounderSkills />
      <FounderContact settings={settings} />
    </div>
  );
}
