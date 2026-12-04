import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLanguage, type Language } from "./i18n";

export async function getLanguage(): Promise<Language> {
  return normalizeLanguage((await cookies()).get(LOCALE_COOKIE)?.value);
}
