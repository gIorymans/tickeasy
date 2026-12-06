/**
 * Name of the cookie that marks a signed-in browser. The route guard only checks
 * its presence; the gateway remains the authority on whether the session is valid.
 */
export const SESSION_COOKIE_NAME = "tickeasy_session";

/** Server-only refresh credential used by the Identity BFF routes. */
export const REFRESH_COOKIE_NAME = "tickeasy_refresh";

/**
 * Path of the refresh cookie: every server route under `/api` that forwards the session (the
 * Identity BFF and the development gateway bridge) must see it to refresh an expired access token.
 */
export const REFRESH_COOKIE_PATH = "/api";

/** Same-origin route that renews the session from the refresh cookie (`app/api/session/refresh`). */
export const SESSION_REFRESH_PATH = "/api/session/refresh";

/** Path the refresh cookie used before, cleared so a stale copy never shadows the current one. */
const LEGACY_REFRESH_COOKIE_PATH = "/api/identity";

/**
 * Domain of the session cookie (`SESSION_COOKIE_DOMAIN`, read at runtime). When the browser calls
 * the gateway on another host of the same site (production: tickeasy.io.vn -> api.tickeasy.io.vn),
 * the cookie must cover both hosts or those calls arrive without credentials. Unset keeps the
 * cookie on the Web App host only, as in development.
 */
function sessionCookieDomain(): string | undefined {
  return process.env.SESSION_COOKIE_DOMAIN?.trim() || undefined;
}

export const DEFAULT_SESSION_MAX_AGE_SECONDS = 15 * 60; // 15 minutes
export const DEFAULT_REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface ResponseCookieOptions {
  domain?: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  path: string;
  maxAge: number;
  priority?: "low" | "medium" | "high";
}

export function getSessionCookieOptions(expiresInSeconds: number = DEFAULT_SESSION_MAX_AGE_SECONDS): ResponseCookieOptions {
  return {
    domain: sessionCookieDomain(),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: expiresInSeconds,
    priority: "high",
  };
}

export function getRefreshCookieOptions(maxAgeSeconds: number = DEFAULT_REFRESH_MAX_AGE_SECONDS): ResponseCookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
    maxAge: maxAgeSeconds,
    priority: "high",
  };
}

export function getClearSessionCookieOptions(): ResponseCookieOptions {
  return {
    domain: sessionCookieDomain(),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    priority: "high",
  };
}

export function getClearRefreshCookieOptions(): ResponseCookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
    maxAge: 0,
    priority: "high",
  };
}

/**
 * Expires cookies left in a former shape: the refresh cookie under its old path and, once the
 * session cookie has a domain, the host-only session cookie set before, which the browser would
 * otherwise keep sending next to the new one. Appended as raw headers because `response.cookies`
 * keeps one cookie per name; call it after the last `response.cookies.set`.
 */
export function expireLegacyCookies(headers: Headers): void {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  headers.append(
    "Set-Cookie",
    `${REFRESH_COOKIE_NAME}=; Path=${LEGACY_REFRESH_COOKIE_PATH}; Max-Age=0; HttpOnly; SameSite=Strict${secure}`,
  );
  if (sessionCookieDomain()) {
    headers.append("Set-Cookie", `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
  }
}
