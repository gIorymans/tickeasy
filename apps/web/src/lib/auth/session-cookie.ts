/**
 * Name of the cookie that marks a signed-in browser. The route guard only checks
 * its presence; the gateway remains the authority on whether the session is valid.
 */
export const SESSION_COOKIE_NAME = "tickeasy_session";

/** Server-only refresh credential used by the Identity BFF routes. */
export const REFRESH_COOKIE_NAME = "tickeasy_refresh";

export const DEFAULT_SESSION_MAX_AGE_SECONDS = 15 * 60; // 15 minutes
export const DEFAULT_REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface ResponseCookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  path: string;
  maxAge: number;
  priority?: "low" | "medium" | "high";
}

export function getSessionCookieOptions(expiresInSeconds: number = DEFAULT_SESSION_MAX_AGE_SECONDS): ResponseCookieOptions {
  return {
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
    path: "/api/identity",
    maxAge: maxAgeSeconds,
    priority: "high",
  };
}

export function getClearSessionCookieOptions(): ResponseCookieOptions {
  return {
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
    path: "/api/identity",
    maxAge: 0,
    priority: "high",
  };
}
