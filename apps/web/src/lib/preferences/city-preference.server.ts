import { cookies } from "next/headers";
import { CITY_PREFERENCE_COOKIE } from "./city-preference";

/**
 * Reads the remembered city from the request. Reading cookies makes the caller
 * request-time, so it must render inside a `<Suspense>` boundary.
 * @returns the raw city code, or null when none was saved
 */
export async function readCityPreference(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(CITY_PREFERENCE_COOKIE)?.value;
  return value ? decodeURIComponent(value) : null;
}
