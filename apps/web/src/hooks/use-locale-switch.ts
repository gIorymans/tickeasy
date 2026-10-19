"use client";

import { useLocale } from "next-intl";
import { useCallback } from "react";
import { useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";

export function isAppLocale(value: unknown): value is AppLocale {
  return routing.locales.some((locale) => locale === value);
}

/**
 * Current locale and a switch that reloads the same page and query in another locale.
 * @param pathname locale-free current path; null (unknown while prerendering) disables switching
 */
export function useLocaleSwitch(pathname: string | null) {
  const locale = useLocale();
  const router = useRouter();
  const currentLocale: AppLocale = isAppLocale(locale) ? locale : routing.defaultLocale;

  const switchTo = useCallback(
    (nextLocale: AppLocale) => {
      if (nextLocale === currentLocale || pathname === null) return;
      router.replace(`${pathname}${window.location.search}`, { locale: nextLocale });
    },
    [currentLocale, pathname, router],
  );

  return { currentLocale, switchTo, canSwitch: pathname !== null };
}
