import { connection } from "next/server";
import type { AppLocale } from "@/i18n/routing";
import { parseSearchFilters, searchFiltersKey, toQueryReader } from "@/lib/search/search-filters";
import { getCachedCategories, getCachedCities } from "@/services/catalog-cache";
import { fetchSearchEvents, type EventSummaryPage } from "@/services/catalog-service";
import type { Category, City } from "@/types/catalog";
import { SearchScreen } from "./search-screen";

interface SearchSectionProps {
  locale: AppLocale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function loadList<T>(load: () => Promise<T[]>, name: string): Promise<{ items: T[]; hasError: boolean }> {
  try {
    return { items: await load(), hasError: false };
  } catch (error) {
    console.error(`Failed to load ${name} for search`, error);
    return { items: [], hasError: true };
  }
}

/**
 * Request-time part of Search: reads the query string, then renders the first page
 * of results on the server so shared links show results without waiting for the client.
 * Must render inside a `<Suspense>` boundary.
 */
export async function SearchSection({ locale, searchParams }: SearchSectionProps) {
  // Quick date ranges and date validation depend on the current time, so results are
  // only computed for a real request, never in a prerender or runtime prefetch.
  await connection();
  const [cities, categories, params] = await Promise.all([
    loadList<City>(() => getCachedCities(locale), "cities"),
    loadList<Category>(() => getCachedCategories(locale), "categories"),
    searchParams,
  ]);
  const filters = parseSearchFilters(toQueryReader(params));

  // A failed first page is not fatal: the client list retries and shows its own error state.
  let initialPage: EventSummaryPage | null = null;
  try {
    initialPage = await fetchSearchEvents({ locale, filters, page: 1 });
  } catch (error) {
    console.error("Failed to load search results on the server", error);
  }

  return (
    <SearchScreen
      cities={cities.items}
      categories={categories.items}
      hasCitiesError={cities.hasError}
      hasCategoriesError={categories.hasError}
      initialPage={initialPage}
      initialFiltersKey={searchFiltersKey(filters)}
    />
  );
}
