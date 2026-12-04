import Link from "next/link";
import { PostCard } from "@/components/site/PostCard";
import { btnPrimary, Container, Empty, inputCls, PageHeading, SectionHeading } from "@/components/ui/kit";
import { CATEGORIES, LAB_NOTICE, SECTIONS } from "@/lib/cyber-lab";
import { listPosts } from "@/lib/posts";
import { requireUser } from "@/lib/auth";
import { returnPath } from "@/lib/url";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cyber Lab", robots: { index: false, follow: false } };

export default async function CyberLabPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser(returnPath("/cyber-lab", await searchParams));
  const language = await getLanguage();
  const { posts } = await listPosts({ type: "hacking", onlyPublished: true, limit: 6 });
  return (
    <Container className="py-14">
      <PageHeading eyebrow="Cyber Lab" title={t(language, "cyber.title")} subtitle={t(language, "cyber.subtitle")} />

      <div className="mb-8">
        <Link href="/cyber-lab/practice" className={btnPrimary}>{t(language, "cyber.practice")} <span aria-hidden="true">→</span></Link>
      </div>

      <form action="/cyber-lab/tutorials" className="mb-12 flex max-w-xl gap-3">
        <label htmlFor="q" className="sr-only">{t(language, "cyber.find")}</label>
        <input id="q" name="q" maxLength={80} placeholder={t(language, "cyber.search")} className={inputCls} />
        <button className={btnPrimary}>{t(language, "cyber.find")}</button>
      </form>

      <section className="mb-16">
        <SectionHeading eyebrow="Section" title={t(language, "cyber.start")} />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(SECTIONS).map(([slug, s]) => (
            <Link key={slug} href={`/cyber-lab/${slug}`} className="rounded-md border border-line p-6 transition hover:border-gold">
              <h3 className="font-display text-xl font-bold">{s.label}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mb-16">
        <SectionHeading eyebrow="Topics" title={t(language, "cyber.topics")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(CATEGORIES).map(([key, c]) => (
            <Link key={key} href={`/cyber-lab/tutorials?category=${key}`} className="group rounded-md bg-card p-5 transition hover:bg-card/70">
              <h3 className="font-medium group-hover:text-link">{c.label}</h3>
              <p className="mt-1 text-sm text-muted">{c.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="Latest" title={t(language, "cyber.recent")} />
        {posts.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => <PostCard key={p.id} post={p} href={`/cyber-lab/articles/${p.slug}`} />)}
          </div>
        ) : <Empty>{t(language, "cyber.empty")}</Empty>}
      </section>

      <p className="mt-16 rounded-md border border-gold/40 bg-gold/10 px-5 py-4 text-sm leading-relaxed">{language === "en" ? t(language, "cyber.notice") : LAB_NOTICE}</p>
    </Container>
  );
}
