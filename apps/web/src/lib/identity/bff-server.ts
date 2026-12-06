import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { IDENTITY_GATEWAY_URL } from "@/config/identity";
import {
  REFRESH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  expireLegacyCookies,
  getClearRefreshCookieOptions,
  getClearSessionCookieOptions,
  getRefreshCookieOptions,
  getSessionCookieOptions,
} from "@/lib/auth/session-cookie";
import { csrfErrorResponse, isCsrfSafe } from "@/lib/identity/csrf.server";

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-type",
  "idempotency-key",
  // Waiting room queue pass on booking-context and holds; without it the gateway answers
  // GATEWAY_ADMISSION_REQUIRED and the buyer bounces between step 1 and the waiting room.
  "x-queue-pass",
];

const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "location",
];

export interface TokenRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class TokenRefreshError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "TokenRefreshError";
  }
}

/** Single-flight mutex map ensuring only one concurrent refresh request runs for a given refresh token. */
const inFlightRefreshes = new Map<string, Promise<TokenRefreshResult>>();

/**
 * How long a successful rotation stays answerable for the refresh token it consumed. Identity
 * deletes a refresh token on use, so a request that left the browser with the old cookie just
 * after another one rotated it would otherwise fail and sign the buyer out.
 */
const ROTATION_GRACE_MS = 30_000;

function getGatewayBaseUrl(): string {
  const url = process.env.IDENTITY_GATEWAY_URL ?? IDENTITY_GATEWAY_URL;
  if (!url) {
    throw new Error("Identity Gateway URL is not configured");
  }
  return url.replace(/\/$/, "");
}

/**
 * Executes or joins an in-flight refresh token rotation call to the Identity service.
 * Prevents race conditions and multiple single-use token burns when concurrent requests expire.
 */
export async function singleFlightRefresh(refreshToken: string): Promise<TokenRefreshResult> {
  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<TokenRefreshResult> => {
    try {
      const response = await fetch(`${getGatewayBaseUrl()}/api/v1/sessions/current/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      });

      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const code =
          body && typeof body === "object" && "code" in body && typeof body.code === "string"
            ? body.code
            : "AUTH_REFRESH_TOKEN_INVALID";
        throw new TokenRefreshError(code);
      }

      const data =
        body && typeof body === "object" && "data" in body
          ? (body as { data: Record<string, unknown> }).data
          : (body as Record<string, unknown> | null);

      if (
        !data ||
        typeof data.accessToken !== "string" ||
        typeof data.refreshToken !== "string"
      ) {
        throw new Error("Invalid token refresh payload structure from gateway");
      }

      return {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresIn: typeof data.expiresIn === "number" ? data.expiresIn : 900,
      };
    } catch (error) {
      inFlightRefreshes.delete(refreshToken);
      throw error;
    }
  })();

  inFlightRefreshes.set(refreshToken, promise);
  promise.then(
    () => {
      const timer = setTimeout(() => {
        if (inFlightRefreshes.get(refreshToken) === promise) inFlightRefreshes.delete(refreshToken);
      }, ROTATION_GRACE_MS);
      timer.unref?.();
    },
    () => undefined,
  );
  return promise;
}

/** Stores a rotated token pair in the HttpOnly session and refresh cookies. */
export function setSessionCookies(response: NextResponse, refreshed: TokenRefreshResult): void {
  response.cookies.set(SESSION_COOKIE_NAME, refreshed.accessToken, getSessionCookieOptions(refreshed.expiresIn));
  response.cookies.set(REFRESH_COOKIE_NAME, refreshed.refreshToken, getRefreshCookieOptions());
  expireLegacyCookies(response.headers);
}

/** Clears both session cookies, ending the browser session. */
export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", getClearSessionCookieOptions());
  response.cookies.set(REFRESH_COOKIE_NAME, "", getClearRefreshCookieOptions());
  expireLegacyCookies(response.headers);
}

/** True when a failed refresh means the account is locked rather than the session ended. */
export function isAccountLockedRefreshError(error: unknown): boolean {
  return error instanceof TokenRefreshError && error.code === "AUTH_ACCOUNT_LOCKED";
}

/**
 * Normalizes segments into a clean `/api/v1/...` target path.
 */
export function normalizeTargetPath(pathSegments: string[] | string): string {
  const rawPath = Array.isArray(pathSegments) ? pathSegments.join("/") : pathSegments;
  let clean = rawPath.trim().replace(/^\/+/, "");

  if (clean.startsWith("api/identity/")) {
    clean = clean.slice("api/identity/".length);
  }
  if (!clean.startsWith("api/v1/")) {
    if (clean.startsWith("api/")) {
      clean = clean.slice("api/".length);
    }
    clean = `api/v1/${clean}`;
  }

  return `/${clean}`;
}

/**
 * Checks whether the target endpoint issues new authentication tokens.
 */
function isTokenIssuingEndpoint(targetPath: string, method: string): boolean {
  if (method !== "POST") return false;
  return (
    targetPath === "/api/v1/sessions" ||
    targetPath === "/api/v1/email-verifications/confirm" ||
    targetPath === "/api/v1/oauth/google/exchange"
  );
}

/**
 * Checks whether the target endpoint terminates the authentication session.
 */
function isLogoutEndpoint(targetPath: string, method: string): boolean {
  return method === "DELETE" && targetPath === "/api/v1/sessions/current";
}

/**
 * Checks whether the target endpoint deletes the current account (cookies must be cleared on 2xx).
 */
function isAccountDeletionEndpoint(targetPath: string, method: string): boolean {
  return method === "DELETE" && targetPath === "/api/v1/accounts/me";
}

/** Public auth requests must never be retried with credentials from an older session. */
function canRefreshRequest(targetPath: string): boolean {
  return !(
    targetPath === "/api/v1/sessions" ||
    targetPath === "/api/v1/sessions/current/refresh" ||
    targetPath.startsWith("/api/v1/email-verifications") ||
    targetPath.startsWith("/api/v1/oauth/google") ||
    targetPath.startsWith("/api/v1/password-resets") ||
    targetPath === "/api/v1/registrations"
  );
}

/**
 * Main BFF forwarding handler for Identity requests.
 * Manages HttpOnly cookie boundaries, CSRF validation, single-flight refresh rotation, and 401 retries.
 */
export async function forwardToIdentityGateway(
  request: NextRequest,
  pathSegments: string[] | string,
): Promise<Response> {
  // 1. CSRF boundary check
  if (!isCsrfSafe(request)) {
    return csrfErrorResponse();
  }

  const targetPath = normalizeTargetPath(pathSegments);
  const targetUrl = `${getGatewayBaseUrl()}${targetPath}${request.nextUrl.search}`;

  let sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const refreshCookie = request.cookies.get(REFRESH_COOKIE_NAME)?.value;

  // The access cookie lives as long as the access token; once it is gone while the refresh cookie
  // remains, rotate first so the call is not answered as a guest.
  let refreshedUpFront: TokenRefreshResult | null = null;
  let refreshRejected = false;
  if (!sessionCookie && refreshCookie && canRefreshRequest(targetPath)) {
    try {
      refreshedUpFront = await singleFlightRefresh(refreshCookie);
      sessionCookie = refreshedUpFront.accessToken;
    } catch (error) {
      // Identity refused the refresh token: the session is over, the call goes out as a guest.
      refreshRejected = error instanceof TokenRefreshError;
    }
  }

  // Build headers to send upstream
  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      upstreamHeaders.set(name, value);
    }
  }

  if (sessionCookie) {
    upstreamHeaders.set("Authorization", `Bearer ${sessionCookie}`);
  }

  // Read request body if present
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(targetUrl, {
      method: request.method,
      headers: upstreamHeaders,
      body: bodyBuffer,
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    return Response.json(
      {
        success: false,
        status: 502,
        code: "GATEWAY_UNREACHABLE",
        message: "Identity Gateway is unavailable",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 2. Handle Login / Token Issuance
  if (
    isTokenIssuingEndpoint(targetPath, request.method) &&
    (upstreamResponse.status === 200 || upstreamResponse.status === 201)
  ) {
    const payload: unknown = await upstreamResponse.json().catch(() => null);
    const data =
      payload && typeof payload === "object" && "data" in payload
        ? ((payload as { data: Record<string, unknown> }).data ?? {})
        : (payload as Record<string, unknown> | null);

    if (
      data &&
      typeof data.accessToken === "string" &&
      typeof data.refreshToken === "string"
    ) {
      const accessToken = data.accessToken;
      const refreshToken = data.refreshToken;
      const expiresIn = typeof data.expiresIn === "number" ? data.expiresIn : 900;

      // Strip sensitive tokens from client-facing payload (HttpOnly cookie boundary)
      const sanitizedData = { ...data };
      delete sanitizedData.accessToken;
      delete sanitizedData.refreshToken;

      const sanitizedPayload =
        payload && typeof payload === "object" && "data" in payload
          ? { ...(payload as Record<string, unknown>), data: sanitizedData }
          : sanitizedData;

      const response = NextResponse.json(sanitizedPayload, {
        status: upstreamResponse.status,
      });

      response.cookies.set(
        SESSION_COOKIE_NAME,
        accessToken,
        getSessionCookieOptions(expiresIn),
      );
      response.cookies.set(
        REFRESH_COOKIE_NAME,
        refreshToken,
        getRefreshCookieOptions(),
      );
      expireLegacyCookies(response.headers);

      response.headers.set("Cache-Control", "no-store");
      return response;
    }
  }

  // 3. Handle Logout (DELETE /api/v1/sessions/current) & successful Account Deletion (DELETE /api/v1/accounts/me)
  if (
    isLogoutEndpoint(targetPath, request.method) ||
    (isAccountDeletionEndpoint(targetPath, request.method) && upstreamResponse.ok)
  ) {
    const payload = await upstreamResponse.json().catch(() => ({
      success: upstreamResponse.ok,
      data: { loggedOut: upstreamResponse.ok },
    }));
    const nextResponse = NextResponse.json(
      payload,
      { status: upstreamResponse.status },
    );

    nextResponse.cookies.set(SESSION_COOKIE_NAME, "", getClearSessionCookieOptions());
    nextResponse.cookies.set(REFRESH_COOKIE_NAME, "", getClearRefreshCookieOptions());
    expireLegacyCookies(nextResponse.headers);
    nextResponse.headers.set("Cache-Control", "no-store");
    return nextResponse;
  }

  // 4. Handle 401 Unauthorized -> Refresh Rotation & Single-Flight Retry Once
  if (upstreamResponse.status === 401 && refreshCookie && !refreshedUpFront && !refreshRejected && canRefreshRequest(targetPath)) {
    try {
      const refreshed = await singleFlightRefresh(refreshCookie);

      // Retry original request ONCE with new access token
      const retryHeaders = new Headers(upstreamHeaders);
      retryHeaders.set("Authorization", `Bearer ${refreshed.accessToken}`);

      const retryResponse = await fetch(targetUrl, {
        method: request.method,
        headers: retryHeaders,
        body: bodyBuffer,
        redirect: "manual",
        cache: "no-store",
      });

      // Wrap response to set updated cookies on browser
      const responseHeaders = new Headers();
      responseHeaders.set("Cache-Control", "no-store");
      for (const name of FORWARDED_RESPONSE_HEADERS) {
        const val = retryResponse.headers.get(name);
        if (val) responseHeaders.set(name, val);
      }

      const retryPayload = await retryResponse.json().catch(() => null);
      const nextClientResponse = NextResponse.json(
        retryPayload,
        { status: retryResponse.status, headers: responseHeaders },
      );

      nextClientResponse.cookies.set(
        SESSION_COOKIE_NAME,
        refreshed.accessToken,
        getSessionCookieOptions(refreshed.expiresIn),
      );
      nextClientResponse.cookies.set(
        REFRESH_COOKIE_NAME,
        refreshed.refreshToken,
        getRefreshCookieOptions(),
      );
      expireLegacyCookies(nextClientResponse.headers);

      return nextClientResponse;
    } catch (error) {
      // Refresh failed (invalid/expired refresh token): clear cookies
      const accountLocked =
        error instanceof TokenRefreshError && error.code === "AUTH_ACCOUNT_LOCKED";
      const errorResponse = NextResponse.json(
        {
          success: false,
          status: accountLocked ? 403 : 401,
          code: accountLocked ? "AUTH_ACCOUNT_LOCKED" : "AUTH_SESSION_EXPIRED",
          message: accountLocked
            ? "Account is locked, please contact support"
            : "Session has expired, please sign in again",
        },
        { status: accountLocked ? 403 : 401, headers: { "Cache-Control": "no-store" } },
      );
      errorResponse.cookies.set(SESSION_COOKIE_NAME, "", getClearSessionCookieOptions());
      errorResponse.cookies.set(REFRESH_COOKIE_NAME, "", getClearRefreshCookieOptions());
      expireLegacyCookies(errorResponse.headers);
      return errorResponse;
    }
  }

  // An access cookie without a usable refresh credential is an ended session, not a guest.
  if (upstreamResponse.status === 401 && (sessionCookie || refreshRejected) && canRefreshRequest(targetPath)) {
    const errorResponse = NextResponse.json(
      {
        success: false,
        status: 401,
        code: "AUTH_SESSION_EXPIRED",
        message: "Session has expired, please sign in again",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    errorResponse.cookies.set(SESSION_COOKIE_NAME, "", getClearSessionCookieOptions());
    errorResponse.cookies.set(REFRESH_COOKIE_NAME, "", getClearRefreshCookieOptions());
    expireLegacyCookies(errorResponse.headers);
    return errorResponse;
  }

  // 5. Standard Upstream Forwarding
  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const val = upstreamResponse.headers.get(name);
    if (val) responseHeaders.set(name, val);
  }

  const response = new NextResponse(upstreamResponse.body, {
    status: upstreamResponse.status,
    headers: responseHeaders,
  });
  if (refreshedUpFront) {
    setSessionCookies(response, refreshedUpFront);
  } else if (refreshRejected) {
    clearSessionCookies(response);
  } else {
    migrateRefreshCookie(request, refreshCookie, response);
  }
  return response;
}

/**
 * Moves a refresh cookie stored under its former path (`/api/identity`, only visible to the Identity
 * BFF) to the current one, so the gateway bridge can refresh too. The browser does not say which
 * path a cookie came from, so a read through the BFF rewrites it in place; a signed-in page reads
 * the account on load, so an existing session moves without a new sign-in.
 */
function migrateRefreshCookie(
  request: NextRequest,
  refreshCookie: string | undefined,
  response: NextResponse,
): void {
  if (!refreshCookie || request.method !== "GET") return;
  if (!request.nextUrl.pathname.startsWith("/api/identity/")) return;
  response.cookies.set(REFRESH_COOKIE_NAME, refreshCookie, getRefreshCookieOptions());
  expireLegacyCookies(response.headers);
}
