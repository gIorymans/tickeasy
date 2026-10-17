/** Select key for "all cities"; city codes are never this value. */
export const ALL_CITIES_KEY = "__all__";

/** Search results loaded per "Show more" step. */
export const SEARCH_PAGE_SIZE = 10;

/** Pause after the last keystroke before the keyword is applied and suggestions are fetched. */
export const KEYWORD_DEBOUNCE_MS = 300;

/** Longest keyword sent to the gateway; longer input is cut. */
export const KEYWORD_MAX_LENGTH = 100;

/** Suggestions are only requested once the keyword has this many characters. */
export const SUGGESTION_MIN_LENGTH = 2;

/** Keyword suggestions shown under the field. */
export const SUGGESTION_LIMIT = 6;

/** Search results and suggestions are reused without refetching for this long. */
export const SEARCH_STALE_MS = 60_000;

export interface PriceRangePreset {
  id: string;
  /** VND integer, inclusive; null means no lower bound. */
  min: number | null;
  /** VND integer, inclusive; null means no upper bound. */
  max: number | null;
}

/**
 * Starting-price ranges offered as chips. UI presets only, not business data:
 * the gateway accepts any `price_min` / `price_max` pair from the URL.
 */
export const PRICE_RANGE_PRESETS: readonly PriceRangePreset[] = [
  { id: "under-200k", min: null, max: 200_000 },
  { id: "200k-500k", min: 200_000, max: 500_000 },
  { id: "500k-1m", min: 500_000, max: 1_000_000 },
  { id: "over-1m", min: 1_000_000, max: null },
];
