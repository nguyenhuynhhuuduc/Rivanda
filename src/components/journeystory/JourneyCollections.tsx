import Link from "next/link";
import { Container, Empty, PageHeading, Pagination, btnOutline, inputCls } from "@/components/ui/kit";
import { journeyCollections } from "@/lib/journeystory-read";
import { collectionPage, journeyHref, journeyPage, journeySort, JOURNEY_SORTS } from "@/lib/journeystory-view";
import { formatDate } from "@/lib/format";
import { JourneyImage } from "./JourneyImage";
import styles from "./JourneyStory.module.css";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";
export async function JourneyCollections({ searchParams, base = "/journeystory" }: { searchParams: Promise<{ sort?: string; page?: string }>; base?: string }) {
  const sp = await searchParams, sort = journeySort(sp.sort);
  const language = await getLanguage();
  const result = await journeyCollections().then(items => ({ ...collectionPage(items, sort, journeyPage(sp.page)), failed: false })).catch(() => ({ journeys: [], total: 0, page: 1, pages: 1, failed: true }));
  return <Container className="py-14">
    <PageHeading eyebrow={t(language, "journey.eyebrow")} title={t(language, "journey.title")} subtitle={t(language, "journey.subtitle")} />
    <nav aria-label={t(language, "journey.eyebrow")} className={styles.links}><Link href="/journeystory/explore">{t(language, "journey.allPhotos")} ↗</Link><Link href="/journeystory/albums">{t(language, "journey.albums")} ↗</Link><Link href="/journeystory/locations">{t(language, "journey.locations")} ↗</Link><Link href="/journeystory/trending">{t(language, "journey.featured")} ↗</Link></nav>
    <div className={styles.toolbar}><p>{result.failed ? t(language, "journey.library") : `${result.total} ${language === "en" ? "journey collections" : "bộ sưu tập hành trình"}`}</p>
      <form action={base} className={styles.sortForm}><label htmlFor="journey-sort">{t(language, "journey.sort")}</label>
        <select id="journey-sort" name="sort" defaultValue={sort} className={inputCls}>{Object.entries(JOURNEY_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button className={btnOutline} type="submit">{t(language, "journey.apply")}</button>
      </form>
    </div>
    {result.failed ? <div role="alert"><Empty>{t(language, "journey.retry")}.</Empty></div>
      : result.journeys.length ? <div className={styles.collections}>{result.journeys.map(t => <article key={t.id} className={styles.collection}>
        <Link href={journeyHref(t.slug)} className={styles.collectionLink}>
          <div className={styles.cover}><JourneyImage file={t.coverFile} title={t.title} /><span className={styles.photoCount}>{t.photoCount} ảnh</span><span className={styles.openArrow} aria-hidden="true">↗</span></div>
          <div className={styles.collectionText}><p className={styles.collectionMeta}>{t.locationName || "Hành trình"}{t.createdAt && <> · <time dateTime={t.createdAt}>{formatDate(t.createdAt)}</time></>}</p><h2>{t.title}</h2>{t.description && <p className={styles.summary}>{t.description}</p>}</div>
        </Link>
      </article>)}</div> : <Empty>{t(language, "journey.empty")}</Empty>}
    <Pagination page={result.page} totalPages={result.pages} hrefFor={page => `${base}?${new URLSearchParams({ sort, page: String(page) })}`} />
  </Container>;
}
