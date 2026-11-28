import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ERROR_PARAM, AUTH_ERRORS, ROUTES } from "@/config/routes";
import { exchangeGoogleCode, hasPlatformAdminRole } from "@/lib/auth/google-oauth.server";
import { resolveLocalizedPostLoginPath } from "@/lib/auth/return-url";
import { publicUrl } from "@/lib/public-url";
import {
  REFRESH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  expireLegacyCookies,
  getRefreshCookieOptions,
  getSessionCookieOptions,
} from "@/lib/auth/session-cookie";

/** Error reasons the Identity callback sends instead of a handoff code. */
const IDENTITY_ERRORS = { cancelled: "cancelled", locked: "locked" } as const;

/** Back to the login screen; a cancelled attempt shows no error, since the user chose it. */
function loginUrl(request: NextRequest, error: string | null): URL {
  const url = publicUrl(ROUTES.login, request);
  if (error) url.searchParams.set(AUTH_ERROR_PARAM, error);
  return url;
}

function loginErrorFor(identityError: string): string | null {
  if (identityError === IDENTITY_ERRORS.cancelled) return null;
  if (identityError === IDENTITY_ERRORS.locked) return AUTH_ERRORS.googleLocked;
  return AUTH_ERRORS.google;
}

/** Consumes the handoff code server-side, stores tokens in HttpOnly cookies, and removes the code URL. */
export async function GET(request: NextRequest) {
  const identityError = request.nextUrl.searchParams.get("error");
  if (identityError) return NextResponse.redirect(loginUrl(request, loginErrorFor(identityError)));

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(loginUrl(request, AUTH_ERRORS.google));

  try {
    const result = await exchangeGoogleCode(code);
    // Same destination as a password sign-in (useCompleteSignIn): a platform admin opens the admin
    // area, anyone else the page they came from, never an admin page.
    const returnUrl = resolveLocalizedPostLoginPath(
      result.returnUrl,
      hasPlatformAdminRole(result.session.accessToken),
    );
    const response = NextResponse.redirect(publicUrl(returnUrl, request));

    response.cookies.set(
      SESSION_COOKIE_NAME,
      result.session.accessToken,
      getSessionCookieOptions(result.session.expiresIn),
    );
    response.cookies.set(
      REFRESH_COOKIE_NAME,
      result.session.refreshToken,
      getRefreshCookieOptions(),
    );
    expireLegacyCookies(response.headers);

    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.redirect(loginUrl(request, AUTH_ERRORS.google));
  }
}
