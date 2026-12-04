import { btnPrimary, Eyebrow, inputCls } from "@/components/ui/kit";
import { joinWaitlistAction } from "./actions";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shop" };

export default async function ShopPage({ searchParams }: { searchParams: Promise<{ joined?: string; error?: string }> }) {
  const sp = await searchParams;
  const language = await getLanguage();
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center px-6 py-28 text-center">
      <Eyebrow>Shop</Eyebrow>
      <h1 className="mt-4 font-display text-5xl font-bold tracking-tight sm:text-6xl">{t(language, "shop.coming")}</h1>
      <p className="mt-6 max-w-xl font-serif text-xl leading-relaxed text-muted">
        {t(language, "shop.intro")}
      </p>
      {sp.joined ? (
        <p role="status" className="mt-10 rounded-md bg-card px-6 py-4">{t(language, "shop.thanks")}</p>
      ) : (
        <form action={joinWaitlistAction} className="mt-10 flex w-full max-w-md flex-col gap-3 sm:flex-row">
          <label htmlFor="email" className="sr-only">Email</label>
          <input id="email" name="email" type="email" required maxLength={255} placeholder={t(language, "shop.email")} autoComplete="email" className={inputCls} />
          <button className={`${btnPrimary} shrink-0`}>{t(language, "shop.notify")}</button>
        </form>
      )}
      {sp.error && <p role="alert" className="mt-4 text-sm text-danger">{t(language, "shop.invalid")}</p>}
    </div>
  );
}
