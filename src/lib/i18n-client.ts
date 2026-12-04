"use client";

import { useEffect, useState } from "react";
import { LOCALE_COOKIE, normalizeLanguage, type Language } from "./i18n";

export function useLanguage(): Language {
  const [language, setLanguage] = useState<Language>("vi");
  useEffect(() => {
    const read = () => {
      const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
      setLanguage(normalizeLanguage(match?.[1]));
    };
    read();
    window.addEventListener("theliems:locale-change", read);
    return () => window.removeEventListener("theliems:locale-change", read);
  }, []);
  return language;
}
