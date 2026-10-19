import { ADMIN_ROUTES } from "@/config/admin-routes";
import {
  AUTH_REASON_PARAM,
  RETURN_URL_PARAM,
  ROUTES,
} from "@/config/routes";
import type { SessionEndReason } from "./session-end-reason";

/**
 * Keeps only same-origin relative paths so the login screen cannot be abused
 * as an open redirect.
 * @param value raw `returnUrl` query value
 * @returns a safe path, or null when the value is missing or points elsewhere
 */
export function sanitizeReturnUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return null;
  }
  return value;
}

/**
 * Page opened after a successful sign-in: the page the account came from, otherwise
 * "Việc cần xử lý" for a platform admin (not the dashboard) and the home page for everyone else.
 * @param returnUrl raw `returnUrl` query value
 * @param isPlatformAdmin true when the account has the platform admin role
 */
export function resolvePostLoginPath(
  returnUrl: string | null | undefined,
  isPlatformAdmin: boolean,
): string {
  return sanitizeReturnUrl(returnUrl) ?? (isPlatformAdmin ? ADMIN_ROUTES.inbox : ROUTES.home);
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
