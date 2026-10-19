import { locale as localeParam } from "next/root-params";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing, type AppLocale } from "./routing";

/**
 * Reads the `[locale]` root param and registers it for static rendering
 * (required by next-intl when `cacheComponents` is on). Root params are part of
 * the App Shell, so reading them outside `<Suspense>` keeps navigation instant,
 * unlike awaiting the `params` prop.
 * @returns the supported locale, falling back to the default
 */
export async function resolvePageLocale(): Promise<AppLocale> {
  const locale = await localeParam();
  const resolved = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(resolved);
  return resolved;
}
