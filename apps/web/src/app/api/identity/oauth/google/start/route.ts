import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ERROR_PARAM, AUTH_ERRORS, ROUTES } from "@/config/routes";
import { sanitizeReturnUrl } from "@/lib/auth/return-url";
import { requestGoogleAuthorization } from "@/lib/auth/google-oauth.server";

function googleErrorUrl(request: NextRequest, returnUrl: string): URL {
  const english = returnUrl === "/en" || returnUrl.startsWith("/en/");
  return new URL(`${english ? "/en" : ""}${ROUTES.login}?${AUTH_ERROR_PARAM}=${AUTH_ERRORS.google}`, request.url);
}

/** Starts Google OAuth through the server-side Identity transport. */
export async function GET(request: NextRequest) {
  const returnUrl = sanitizeReturnUrl(request.nextUrl.searchParams.get("return_url")) ?? "/";
  try {
    const authorizationUrl = await requestGoogleAuthorization(returnUrl);
    const response = NextResponse.redirect(authorizationUrl);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.redirect(googleErrorUrl(request, returnUrl));
  }
}
