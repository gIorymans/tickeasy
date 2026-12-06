import { NextResponse, type NextRequest } from "next/server";
import { AUTH_REASON_PARAM } from "@/config/routes";
import { REFRESH_COOKIE_NAME } from "@/lib/auth/session-cookie";
import {
  clearSessionCookies,
  isAccountLockedRefreshError,
  setSessionCookies,
  singleFlightRefresh,
} from "@/lib/identity/bff-server";
import { csrfErrorResponse, isCsrfSafe } from "@/lib/identity/csrf.server";

/**
 * Renews the browser session from the HttpOnly refresh cookie (path `/api`, so only server routes
 * under `/api` can read it).
 *
 * - `POST`: called by the browser API client after a 401 from the gateway; answers 204 with new
 *   cookies, or 401/403 with the cookies cleared.
 * - `GET ?next=...&login=...`: the route guard sends a page request here when the access cookie has
 *   expired; it redirects back to `next` with new cookies, or to `login` when the session is over.
 */

const NO_STORE = { "Cache-Control": "no-store" };

/** Query flag marking the second, same-site attempt of the GET flow (see `bounce`). */
const BOUNCED_PARAM = "bounced";

/** Keeps only same-origin relative paths so the route cannot be used as an open redirect. */
function safeLocalPath(value: string | null, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

export async function POST(request: NextRequest): Promise<Response> {
  if (!isCsrfSafe(request)) return csrfErrorResponse();

  const refreshCookie = request.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!refreshCookie) {
    return NextResponse.json(
      { success: false, status: 401, code: "ERR_UNAUTHORIZED", message: "No session to refresh" },
      { status: 401, headers: NO_STORE },
    );
  }

  try {
    const refreshed = await singleFlightRefresh(refreshCookie);
    const response = new NextResponse(null, { status: 204, headers: NO_STORE });
    setSessionCookies(response, refreshed);
    return response;
  } catch (error) {
    const locked = isAccountLockedRefreshError(error);
    const response = NextResponse.json(
      {
        success: false,
        status: locked ? 403 : 401,
        code: locked ? "AUTH_ACCOUNT_LOCKED" : "AUTH_SESSION_EXPIRED",
        message: locked ? "Account is locked, please contact support" : "Session has expired, please sign in again",
      },
      { status: locked ? 403 : 401, headers: NO_STORE },
    );
    clearSessionCookies(response);
    return response;
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = request.nextUrl;
  const next = safeLocalPath(searchParams.get("next"), "/");
  const login = safeLocalPath(searchParams.get("login"), "/login");
  const refreshCookie = request.cookies.get(REFRESH_COOKIE_NAME)?.value;

  if (!refreshCookie) {
    // The refresh cookie is SameSite=Strict: a page opened from another site (a link in an email)
    // arrives without it. Re-request once from this origin, which carries it.
    if (!searchParams.has(BOUNCED_PARAM)) return bounce(request);
    return NextResponse.redirect(new URL(login, request.url), { headers: NO_STORE });
  }

  try {
    const refreshed = await singleFlightRefresh(refreshCookie);
    const response = NextResponse.redirect(new URL(next, request.url), { headers: NO_STORE });
    setSessionCookies(response, refreshed);
    return response;
  } catch (error) {
    const reason = isAccountLockedRefreshError(error) ? "locked" : "expired";
    const target = new URL(login, request.url);
    target.searchParams.set(AUTH_REASON_PARAM, reason);
    const response = NextResponse.redirect(target, { headers: NO_STORE });
    clearSessionCookies(response);
    return response;
  }
}

/** A tiny page that reloads this route from its own origin, so SameSite=Strict cookies are sent. */
function bounce(request: NextRequest): Response {
  const target = new URL(request.nextUrl.pathname, request.url);
  request.nextUrl.searchParams.forEach((value, key) => target.searchParams.set(key, value));
  target.searchParams.set(BOUNCED_PARAM, "1");
  const href = `${target.pathname}${target.search}`.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return new Response(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${href}"></head><body></body></html>`,
    { status: 200, headers: { ...NO_STORE, "Content-Type": "text/html; charset=utf-8" } },
  );
}
