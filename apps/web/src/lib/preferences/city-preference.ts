/**
 * Cookie that remembers the city picked on the home page. A cookie (not localStorage)
 * lets the server render the upcoming list for that city on the next visit.
 */
export const CITY_PREFERENCE_COOKIE = "tickeasy_city";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * Stores the chosen city in the browser; null forgets it (all cities).
 * @param cityCode `venue.city.code`, e.g. `HCM`
 */
export function saveCityPreference(cityCode: string | null): void {
  document.cookie = cityCode
    ? `${CITY_PREFERENCE_COOKIE}=${encodeURIComponent(cityCode)}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`
    : `${CITY_PREFERENCE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/**
 * Keeps a remembered city only while it is still offered by the picker.
 * @returns the city code, or null when missing or no longer available
 */
export function resolveCityCode(
  value: string | null | undefined,
  availableCodes: readonly string[],
): string | null {
  if (!value) return null;
  return availableCodes.includes(value) ? value : null;
}
