import Link from "next/link";
import { btnOutline, btnPrimary, Container, Eyebrow } from "@/components/ui/kit";
import type { HomeSettings } from "@/lib/settings";
import type { Language } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

type ChannelItem = {
  key: string;
  label: string;
  value: string | null;
  href: string | null;
  external?: boolean;
};

export function FounderContact({ settings, language = "vi" }: { settings: HomeSettings; language?: Language }) {
  const channels: ChannelItem[] = [
    {
      key: "email",
      label: "Email",
      value: settings.contactEmail || null,
      href: settings.contactEmail ? `mailto:${settings.contactEmail}` : null,
    },
    {
      key: "instagram",
      label: "Instagram",
      value: settings.instagramUrl ? tr(language, "Theo dõi trên Instagram", "Follow on Instagram") : null,
      href: settings.instagramUrl || null,
      external: true,
    },
    {
      key: "facebook",
      label: "Facebook",
      value: settings.facebookUrl ? tr(language, "Kết nối qua Facebook", "Connect on Facebook") : null,
      href: settings.facebookUrl || null,
      external: true,
    },
    {
      key: "x",
      label: "X (Twitter)",
      value: settings.xUrl ? tr(language, "Kết nối trên X", "Connect on X") : null,
      href: settings.xUrl || null,
      external: true,
    },
  ];

  return (
    <section id="connect" aria-labelledby="founder-connect-heading" className="py-16 sm:py-20">
      <Container>
        <div className="overflow-hidden rounded-3xl border border-line bg-surface p-7 shadow-xs sm:p-10 lg:p-12">
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div>
              <Eyebrow>Contact</Eyebrow>
              <h2 id="founder-connect-heading" className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                Let&apos;s Connect
              </h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
                {tr(language, "Nếu bạn muốn trao đổi về công nghệ, Linux, nhiếp ảnh hoặc cùng hợp tác trong một dự án mới, hãy kết nối qua các kênh bên dưới.", "If you want to talk about technology, Linux, photography or collaborate on a new project, connect through the channels below.")}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {settings.contactEmail ? (
                  <a href={`mailto:${settings.contactEmail}`} className={btnPrimary}>
                    {tr(language, "Gửi email trực tiếp", "Email me directly")}
                  </a>
                ) : (
                  <Link href="/contact" className={btnPrimary}>
                    {tr(language, "Trang liên hệ", "Contact page")}
                  </Link>
                )}
                <Link href="/documents/blog" className={btnOutline}>
                  {tr(language, "Đọc Blog chia sẻ", "Read the Blog")}
                </Link>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {channels.map((ch) =>
                ch.href && ch.value ? (
                  <a
                    key={ch.key}
                    href={ch.href}
                    {...(ch.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group flex flex-col justify-between rounded-2xl border border-line bg-bg p-4 transition hover:border-gold/60 hover:bg-card/50"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-link">
                      {ch.label}
                    </span>
                    <span className="mt-2 break-all text-sm font-semibold text-fg transition group-hover:text-link">
                      {ch.value} →
                    </span>
                  </a>
                ) : (
                  <div
                    key={ch.key}
                    className="flex flex-col justify-between rounded-2xl border border-dashed border-line bg-bg/60 p-4"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      {ch.label}
                    </span>
                    <span className="mt-2 text-sm text-muted">
                      {tr(language, "Kênh liên hệ sẽ được cập nhật sau", "This channel will be available soon")}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
