/** Base URL of the API Gateway, the single entry point for buyer requests. */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

/**
 * Mock mode is on until a gateway URL is configured, so screens can be built
 * before the backend endpoints exist.
 */
export const IS_MOCK_API =
  process.env.NEXT_PUBLIC_API_MOCK === "true" || API_BASE_URL === "";

export const API_PATHS = {
  currentAccount: "/api/v1/accounts/me",
  currentSession: "/api/v1/sessions/current",
  notifications: "/api/v1/notifications",
  /** List endpoint; one event is read at `${events}/{slug}`. */
  events: "/api/v1/events",
  eventSuggestions: "/api/v1/events/suggestions",
  categories: "/api/v1/categories",
  cities: "/api/v1/cities",
} as const;

/** How often the unread notification badge is refreshed. */
export const UNREAD_COUNT_REFRESH_MS = 60_000;

/** Featured posters shown on the home page strip. */
export const FEATURED_EVENTS_LIMIT = 10;

/** Upcoming events loaded per "Show more" step on the home page. */
export const UPCOMING_EVENTS_PAGE_SIZE = 10;
