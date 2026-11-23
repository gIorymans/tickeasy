import { ADMIN_ROUTES } from "./admin-routes";
import { ORG_ROUTES } from "./org-routes";

/**
 * Central list of buyer-facing paths (without locale prefix).
 * Screens owned by later tasks are referenced here so navigation stays consistent.
 */
export const ROUTES = {
  home: "/",
  search: "/search",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  myTickets: "/my-tickets",
  orders: "/orders",
  profile: "/profile",
  notifications: "/notifications",
  booking: "/booking",
  termsOfUse: "/policies/terms-of-use",
  privacyPolicy: "/policies/privacy",
  refundPolicy: "/policies/refund",
  organizerRegistration: "/organizer/register",
  organizerApplication: "/organizer/application",
} as const;

/** Prefix of organizer registration and its status page. */
const ORGANIZER_PATH_PREFIX = "/organizer";

/**
 * Path prefixes that require a signed-in account: buyer pages (business rule 2.2: no guest
 * checkout), organizer registration (rule 3.1: an active account applies) and the organization
 * workspace and the platform admin area.
 */
export const PROTECTED_PATH_PREFIXES: readonly string[] = [
  ROUTES.booking,
  ROUTES.myTickets,
  ROUTES.orders,
  ROUTES.profile,
  ROUTES.notifications,
  ORGANIZER_PATH_PREFIX,
  ORG_ROUTES.root,
  ADMIN_ROUTES.root,
];

/**
 * Sign-in, sign-up and password reset screens. A `returnUrl` pointing at one of them is ignored,
 * and the header sign-in button on them keeps the current `returnUrl` instead of adding one.
 */
export const AUTH_PATH_PREFIXES: readonly string[] = [
  ROUTES.login,
  ROUTES.register,
  ROUTES.forgotPassword,
];

/** Paths where the offline banner is suppressed because the ticket wallet works offline. */
export const OFFLINE_CAPABLE_PATH_PREFIXES: readonly string[] = [
  ROUTES.myTickets,
];

/** Query parameter names shared between the route guard and the login screen. */
export const RETURN_URL_PARAM = "returnUrl";
export const AUTH_REASON_PARAM = "reason";
/** Set by the Google callback route when the browser comes back from Google without a session. */
export const AUTH_ERROR_PARAM = "error";
/** Values of {@link AUTH_ERROR_PARAM}: Google sign-in failed, or the account is locked. */
export const AUTH_ERRORS = { google: "google", googleLocked: "google_locked" } as const;
export const SEARCH_KEYWORD_PARAM = "q";
export const SEARCH_CITY_PARAM = "city";
export const SEARCH_CATEGORY_PARAM = "category";
/** Quick date range: `today`, `weekend` or `month`. */
export const SEARCH_DATE_PARAM = "date";
/** Custom date range bounds, `YYYY-MM-DD` in the venue time zone. */
export const SEARCH_FROM_PARAM = "from";
export const SEARCH_TO_PARAM = "to";
/** Starting price bounds, VND integers. */
export const SEARCH_PRICE_MIN_PARAM = "price_min";
export const SEARCH_PRICE_MAX_PARAM = "price_max";
/** Result order: `date` (default, omitted) or `price_asc`. */
export const SEARCH_SORT_PARAM = "sort";
/** Session picked on the event detail page, kept so sign-in returns to the same session. */
export const EVENT_SESSION_PARAM = "session";

/**
 * Event detail path (without locale prefix).
 * @param slug URL-friendly event identifier (`events.slug`)
 */
export function eventDetailPath(slug: string): string {
  return `/events/${encodeURIComponent(slug)}`;
}

/**
 * Event detail path with one session preselected.
 * @param slug `events.slug`
 * @param sessionId `event_sessions` id
 */
export function eventSessionPath(slug: string, sessionId: string): string {
  const query = new URLSearchParams({ [EVENT_SESSION_PARAM]: sessionId });
  return `${eventDetailPath(slug)}?${query}`;
}

/** Query parameter naming the event of a waiting room, so the page can show its name and session. */
export const WAITING_ROOM_EVENT_PARAM = "event";

/**
 * Virtual waiting room for one session (TASK 06). Under `/booking` so the sign-in guard applies.
 * @param sessionId `event_sessions` id
 * @param eventSlug `events.slug`; without it the page shows the queue but not the event header
 */
export function waitingRoomPath(sessionId: string, eventSlug?: string): string {
  const path = `${ROUTES.booking}/${encodeURIComponent(sessionId)}/waiting-room`;
  if (!eventSlug) return path;
  return `${path}?${new URLSearchParams({ [WAITING_ROOM_EVENT_PARAM]: eventSlug })}`;
}

const WAITING_ROOM_PATH_PATTERN = new RegExp(`^${ROUTES.booking}/[^/]+/waiting-room$`);

/**
 * Returns true on a waiting room page, which shows its own connection state instead of the
 * shared offline banner.
 * @param pathname locale-free pathname
 */
export function isWaitingRoomPath(pathname: string): boolean {
  return WAITING_ROOM_PATH_PATTERN.test(pathname);
}

/**
 * Booking step 1, "Chọn vé" (TASK 07).
 * @param sessionId `event_sessions` id
 */
export function bookingTicketsPath(sessionId: string): string {
  return `${ROUTES.booking}/${encodeURIComponent(sessionId)}/tickets`;
}

/**
 * Booking step 2, "Thông tin" (TASK 08): ticket recipient, voucher and the gateway-priced total.
 * @param sessionId `event_sessions` id
 */
export function bookingDetailsPath(sessionId: string): string {
  return `${ROUTES.booking}/${encodeURIComponent(sessionId)}/details`;
}

/**
 * Booking step 3, "Thanh toán" (TASK 09): confirmation, payment method and the hand-off to MoMo.
 * @param sessionId `event_sessions` id
 */
export function bookingPaymentPath(sessionId: string): string {
  return `${ROUTES.booking}/${encodeURIComponent(sessionId)}/payment`;
}

/**
 * Payment result of one order (TASK 10), where MoMo sends the browser back after paying. Under
 * `/orders`, so the sign-in guard applies.
 * @param orderId `orders.id`
 */
export function paymentResultPath(orderId: string): string {
  return `${ROUTES.orders}/${encodeURIComponent(orderId)}/payment-result`;
}

/**
 * Ticket detail with the dynamic QR (TASK 12). Under `/my-tickets`, so the sign-in guard applies and
 * the offline wallet serves it.
 * @param ticketId `tickets.id`
 */
export function ticketDetailPath(ticketId: string): string {
  return `${ROUTES.myTickets}/${encodeURIComponent(ticketId)}`;
}

/**
 * "Yêu cầu hủy vé" for one ticket (TASK 13). Outside the offline wallet pages: cancelling needs the
 * network.
 * @param ticketId `tickets.id`
 */
export function ticketCancelPath(ticketId: string): string {
  return `${ticketDetailPath(ticketId)}/cancel`;
}

/** Query parameter of the "Vé của tôi" tab: `past`, or absent for upcoming tickets. */
export const MY_TICKETS_TAB_PARAM = "tab";

/**
 * Prefix shared by every step of one session's booking flow, used to tell "moving between
 * steps" from "leaving the booking" while tickets are held.
 * @param sessionId `event_sessions` id
 */
export function bookingFlowPrefix(sessionId: string): string {
  return `${ROUTES.booking}/${encodeURIComponent(sessionId)}`;
}

/**
 * Returns true when `pathname` equals `prefix` or is nested below it.
 * @param pathname locale-free pathname, e.g. `/orders/123`
 * @param prefix route prefix, e.g. `/orders`
 */
export function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
