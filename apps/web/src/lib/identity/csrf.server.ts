import "server-only";
import type { NextRequest } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Validates whether an incoming HTTP request across the BFF boundary is safe from Cross-Site Request Forgery.
 * Next.js route handlers automatically include HttpOnly cookies, so state-mutating requests
 * (POST, PUT, PATCH, DELETE) must pass CSRF validation.
 */
export function isCsrfSafe(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method)) {
    return true;
  }

  // 1. Explicit cross-site fetch metadata flag
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return false;
  }

  // 2. Custom header check (preflighted by browsers on cross-origin requests)
  const clientHeader = request.headers.get("x-tickeasy-client");
  const requestedWith = request.headers.get("x-requested-with");
  if (clientHeader === "web" || Boolean(requestedWith)) {
    return true;
  }

  // 3. Origin check: verify origin matches request host
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host === request.nextUrl.host) {
        return true;
      }
      if (
        process.env.NODE_ENV !== "production" &&
        LOOPBACK_HOSTS.has(originUrl.hostname) &&
        LOOPBACK_HOSTS.has(request.nextUrl.hostname)
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  // 4. Referer fallback when origin is absent
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (refererUrl.host === request.nextUrl.host) {
        return true;
      }
      if (
        process.env.NODE_ENV !== "production" &&
        LOOPBACK_HOSTS.has(refererUrl.hostname) &&
        LOOPBACK_HOSTS.has(request.nextUrl.hostname)
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  // If no trusted headers or origin/referer matched, reject mutating request
  return false;
}

export function csrfErrorResponse(): Response {
  return Response.json(
    {
      success: false,
      status: 403,
      code: "CSRF_FORBIDDEN",
      message: "Cross-site request forbidden by BFF security boundary",
    },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
