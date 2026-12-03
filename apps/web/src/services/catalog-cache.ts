import { cacheLife } from "next/cache";
import { API_BASE_URL } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import {
  fetchCategories,
  fetchCategoryPreviewEvents,
  fetchEventCities,
  fetchFeaturedEvents,
} from "./catalog-service";

// Server-only cached reads for admin-configured catalog data shown on the home page.
// Caching lets these sections ship in the static shell (NFR01: home is a hot read path).

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

async function readOrEmptyDuringBuild<T>(loader: () => Promise<T[]>): Promise<T[]> {
  if (isBuildPhase() && !API_BASE_URL) {
    // Keep at least "minutes" so Next.js 16 Cache Components treats the entry as static-prerenderable;
    // "seconds" is classified as a dynamic "use cache" and rejected outside <Suspense> during build.
    cacheLife("minutes");
    return [];
  }
  try {
    return await loader();
  } catch (error) {
    if (isBuildPhase()) {
      cacheLife("minutes");
      return [];
    }
    throw error;
  }
}

/** Featured events; the admin may change the selection at any time, so it stays short-lived. */
export async function getCachedFeaturedEvents(locale: AppLocale) {
  "use cache";
  cacheLife("minutes");
  return readOrEmptyDuringBuild(() => fetchFeaturedEvents(locale));
}

/** Active categories in admin display order. */
export async function getCachedCategories(locale: AppLocale) {
  "use cache";
  cacheLife("minutes");
  return readOrEmptyDuringBuild(() => fetchCategories(locale));
}

/** The first upcoming events of one category, previewed on the home page. */
export async function getCachedCategoryPreviewEvents(locale: AppLocale, categorySlug: string) {
  "use cache";
  cacheLife("minutes");
  return readOrEmptyDuringBuild(() => fetchCategoryPreviewEvents({ locale, categorySlug }));
}

/** Cities offered by the city picker. */
export async function getCachedCities(locale: AppLocale) {
  "use cache";
  cacheLife("hours");
  return readOrEmptyDuringBuild(() => fetchEventCities(locale));
}
