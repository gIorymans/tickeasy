/** Quick date ranges offered as chips, resolved in the venue time zone. */
export type SearchDatePreset = "today" | "weekend" | "month";

/** Result order: nearest session first, or lowest starting price first. */
export type SearchSort = "date" | "price_asc";

/** Every search filter as read from, and written to, the query string. */
export interface SearchFilters {
  /** Trimmed keyword; empty when not filtering by keyword. */
  keyword: string;
  /** `venue.city.code` */
  cityCode: string | null;
  /** `categories.slug` */
  categorySlug: string | null;
  /** Takes precedence over the custom range. */
  datePreset: SearchDatePreset | null;
  /** Custom range start, `YYYY-MM-DD` in `Asia/Ho_Chi_Minh`, inclusive. */
  dateFrom: string | null;
  /** Custom range end, `YYYY-MM-DD` in `Asia/Ho_Chi_Minh`, inclusive. */
  dateTo: string | null;
  /** Starting price lower bound, VND integer, inclusive. */
  priceMin: number | null;
  /** Starting price upper bound, VND integer, inclusive. */
  priceMax: number | null;
  sort: SearchSort;
}

/** Filters the buyer can remove one by one from the active filter list. */
export type RemovableSearchFilter = "keyword" | "city" | "category" | "date" | "price";

/** Search criteria in the form sent to the gateway (`GET /api/v1/events` filter parameters). */
export interface EventSearchCriteria {
  keyword: string;
  cityCode: string | null;
  categorySlug: string | null;
  /** UTC ISO 8601 bounds on the session start, inclusive. */
  startsFrom: string | null;
  startsTo: string | null;
  /** VND integers, inclusive, compared with the event's lowest ticket price. */
  priceMin: number | null;
  priceMax: number | null;
  sort: "next_session_starts_at" | "min_price";
}
