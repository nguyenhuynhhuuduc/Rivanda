import { SocialIcons } from "@/components/SocialIcons";
import { Container, PageHeading } from "@/components/ui/kit";
import { getHomeSettings } from "@/lib/settings";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Liên hệ" };

export default async function ContactPage() {
  const s = await getHomeSettings();
  const language = await getLanguage();
  const hasSocial = s.instagramUrl || s.xUrl || s.facebookUrl;
  return (
    <Container className="max-w-3xl py-16">
      <PageHeading eyebrow={tr(language, "Liên hệ", "Contact")} title={tr(language, "Hãy kết nối", "Let's connect")} subtitle={tr(language, "Muốn hợp tác, hỏi về một bài viết hay chỉ chào một tiếng, cứ nhắn cho tôi.", "Whether you want to collaborate, ask about an article, or simply say hello, send me a message.")} />
      <div className="space-y-8">
        {s.contactEmail && (
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-link">Email</p>
            <a href={`mailto:${s.contactEmail}`} className="mt-2 block font-display text-2xl font-bold hover:text-link">{s.contactEmail}</a>
          </div>
        )}
        {hasSocial && (
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-link">{tr(language, "Mạng xã hội", "Social links")}</p>
            <div className="mt-2"><SocialIcons instagramUrl={s.instagramUrl} xUrl={s.xUrl} facebookUrl={s.facebookUrl} /></div>
          </div>
        )}
        {!s.contactEmail && !hasSocial && <p className="text-muted">{tr(language, "Thông tin liên hệ sẽ được cập nhật sớm.", "Contact details will be updated soon.")}</p>}
      </div>
    </Container>
  );
}
