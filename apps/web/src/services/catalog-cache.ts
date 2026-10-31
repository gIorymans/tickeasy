import { cacheLife } from "next/cache";
import type { AppLocale } from "@/i18n/routing";
import { fetchCategories, fetchEventCities, fetchFeaturedEvents } from "./catalog-service";

// Server-only cached reads for admin-configured catalog data shown on the home page.
// Caching lets these sections ship in the static shell (NFR01: home is a hot read path).

/** Featured events; the admin may change the selection at any time, so it stays short-lived. */
export async function getCachedFeaturedEvents(locale: AppLocale) {
  "use cache";
  cacheLife("minutes");
  return fetchFeaturedEvents(locale);
}

/** Active categories in admin display order. */
export async function getCachedCategories(locale: AppLocale) {
  "use cache";
  cacheLife("minutes");
  return fetchCategories(locale);
}

/** Cities offered by the city picker. */
export async function getCachedCities(locale: AppLocale) {
  "use cache";
  cacheLife("hours");
  return fetchEventCities(locale);
}
