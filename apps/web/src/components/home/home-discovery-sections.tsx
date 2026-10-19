import type { AppLocale } from "@/i18n/routing";
import { readCityPreference } from "@/lib/preferences/city-preference.server";
import { resolveCityCode } from "@/lib/preferences/city-preference";
import { getCachedCities } from "@/services/catalog-cache";
import { fetchUpcomingEvents, type EventSummaryPage } from "@/services/catalog-service";
import type { City } from "@/types/catalog";
import { QuickSearch } from "./quick-search";
import { UpcomingEvents } from "./upcoming-events";

// Request-time sections: both read the remembered city cookie, so each renders
// inside its own <Suspense> boundary while the cached sections stay in the static shell.

async function loadCitySelection(locale: AppLocale) {
  let cities: City[] = [];
  let hasCitiesError = false;
  try {
    cities = await getCachedCities(locale);
  } catch (error) {
    console.error("Failed to load cities", error);
    hasCitiesError = true;
  }
  const cityCode = resolveCityCode(
    await readCityPreference(),
    cities.map((city) => city.code),
  );
  return { cities, cityCode, hasCitiesError };
}

export async function QuickSearchSection({ locale }: { locale: AppLocale }) {
  const { cities, cityCode, hasCitiesError } = await loadCitySelection(locale);
  return <QuickSearch cities={cities} initialCityCode={cityCode} hasCitiesError={hasCitiesError} />;
}

export async function UpcomingEventsSection({ locale }: { locale: AppLocale }) {
  const { cities, cityCode } = await loadCitySelection(locale);

  // A failed first page is not fatal: the client list retries and shows its own error state.
  let initialPage: EventSummaryPage | null = null;
  try {
    initialPage = await fetchUpcomingEvents({ locale, cityCode, page: 1 });
  } catch (error) {
    console.error("Failed to load upcoming events on the server", error);
  }

  return <UpcomingEvents cities={cities} initialCityCode={cityCode} initialPage={initialPage} />;
}
