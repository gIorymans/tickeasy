/**
 * Central list of buyer-facing paths (without locale prefix).
 * Screens owned by later tasks are referenced here so navigation stays consistent.
 */
export const ROUTES = {
  home: "/",
  search: "/search",
  login: "/login",
  myTickets: "/my-tickets",
  orders: "/orders",
  profile: "/profile",
  notifications: "/notifications",
  booking: "/booking",
  termsOfUse: "/policies/terms-of-use",
  privacyPolicy: "/policies/privacy",
  refundPolicy: "/policies/refund",
  organizerRegistration: "/organizer/register",
} as const;

/** Path prefixes that require a signed-in buyer (business rule 2.2: no guest checkout). */
export const PROTECTED_PATH_PREFIXES: readonly string[] = [
  ROUTES.booking,
  ROUTES.myTickets,
  ROUTES.orders,
  ROUTES.profile,
  ROUTES.notifications,
];

/** Paths where the offline banner is suppressed because the ticket wallet works offline. */
export const OFFLINE_CAPABLE_PATH_PREFIXES: readonly string[] = [
  ROUTES.myTickets,
];

/** Query parameter names shared between the route guard and the login screen. */
export const RETURN_URL_PARAM = "returnUrl";
export const AUTH_REASON_PARAM = "reason";
export const SEARCH_KEYWORD_PARAM = "q";
export const SEARCH_CITY_PARAM = "city";
export const SEARCH_CATEGORY_PARAM = "category";

/**
 * Event detail path (without locale prefix).
 * @param slug URL-friendly event identifier (`events.slug`)
 */
export function eventDetailPath(slug: string): string {
  return `/events/${encodeURIComponent(slug)}`;
}

/**
 * Returns true when `pathname` equals `prefix` or is nested below it.
 * @param pathname locale-free pathname, e.g. `/orders/123`
 * @param prefix route prefix, e.g. `/orders`
 */
export function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
