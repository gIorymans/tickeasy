import { ADMIN_ROUTES } from "@/config/admin-routes";
import {
  AUTH_PATH_PREFIXES,
  AUTH_REASON_PARAM,
  matchesPathPrefix,
  RETURN_URL_PARAM,
  ROUTES,
} from "@/config/routes";
import type { SessionEndReason } from "./session-end-reason";

/**
 * Keeps only same-origin relative paths so the login screen cannot be abused
 * as an open redirect. Sign-in, sign-up and password reset pages are dropped too, so finishing
 * one of them never lands on another.
 * @param value raw `returnUrl` query value
 * @returns a safe path, or null when the value is missing or points elsewhere
 */
export function sanitizeReturnUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return null;
  }
  const pathname = value.split(/[?#]/)[0] ?? value;
  if (AUTH_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix))) return null;
  return value;
}

/**
 * Page opened after a successful sign-in. A platform admin always stays in the admin area: the page
 * they came from only counts when it is an admin page, otherwise "Việc cần xử lý" opens (not the
 * dashboard). Everyone else returns to the page they came from, or the home page; an admin page
 * left over from an admin's session (sign-out there keeps it as returnUrl) counts as no page.
 * @param returnUrl raw `returnUrl` query value
 * @param isPlatformAdmin true when the account has the platform admin role
 */
export function resolvePostLoginPath(
  returnUrl: string | null | undefined,
  isPlatformAdmin: boolean,
): string {
  const safeReturnUrl = sanitizeReturnUrl(returnUrl);
  const pathname = safeReturnUrl?.split(/[?#]/)[0] ?? "";
  const isAdminPage = safeReturnUrl !== null && matchesPathPrefix(pathname, ADMIN_ROUTES.root);
  if (!isPlatformAdmin) return safeReturnUrl && !isAdminPage ? safeReturnUrl : ROUTES.home;
  return isAdminPage ? safeReturnUrl : ADMIN_ROUTES.inbox;
}

/** Locale prefixes that appear in paths (the default locale has none, see i18n/routing.ts). */
const PREFIXED_LOCALES = ["en"] as const;

/**
 * Same as {@link resolvePostLoginPath} for a locale-aware path such as `/en/events`, used where no
 * locale-aware router is at hand (the Google callback route). The locale prefix is kept.
 * @param returnUrl raw, locale-aware `returnUrl` value
 * @param isPlatformAdmin true when the account has the platform admin role
 */
export function resolveLocalizedPostLoginPath(
  returnUrl: string | null | undefined,
  isPlatformAdmin: boolean,
): string {
  const safeReturnUrl = sanitizeReturnUrl(returnUrl);
  const locale = PREFIXED_LOCALES.find(
    (code) => safeReturnUrl !== null && matchesPathPrefix(safeReturnUrl.split(/[?#]/)[0] ?? "", `/${code}`),
  );
  if (!locale || !safeReturnUrl) return resolvePostLoginPath(safeReturnUrl, isPlatformAdmin);
  const target = resolvePostLoginPath(safeReturnUrl.slice(locale.length + 1) || ROUTES.home, isPlatformAdmin);
  return target === ROUTES.home ? `/${locale}` : `/${locale}${target}`;
}

/**
 * Builds the locale-free login path that brings the buyer back afterwards.
 * @param returnUrl path (with query) to resume after signing in
 * @param reason why the previous session ended, shown on the login screen
 */
export function buildLoginPath(returnUrl: string | null, reason?: SessionEndReason): string {
  const params = new URLSearchParams();
  const safeReturnUrl = sanitizeReturnUrl(returnUrl);
  if (safeReturnUrl) params.set(RETURN_URL_PARAM, safeReturnUrl);
  if (reason) params.set(AUTH_REASON_PARAM, reason);
  const query = params.toString();
  return query ? `${ROUTES.login}?${query}` : ROUTES.login;
}

/**
 * Path of an account screen (sign-in, sign-up, password reset) that keeps the visitor's
 * `returnUrl`, so moving between these screens still ends on the page they came from.
 * @param route `ROUTES.login`, `ROUTES.register` or `ROUTES.forgotPassword`
 * @param returnUrl raw `returnUrl` query value; unsafe values are dropped
 */
export function buildAuthPath(route: string, returnUrl: string | null): string {
  const safeReturnUrl = sanitizeReturnUrl(returnUrl);
  if (!safeReturnUrl) return route;
  return `${route}?${new URLSearchParams({ [RETURN_URL_PARAM]: safeReturnUrl })}`;
}
