import { NextResponse, type NextRequest } from "next/server";
import { exchangeGoogleCode } from "@/lib/auth/google-oauth.server";
import { sanitizeReturnUrl } from "@/lib/auth/return-url";
import { REFRESH_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";

const REFRESH_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function googleErrorUrl(request: NextRequest): URL {
  return new URL("/login?error=google", request.url);
}

/** Consumes the handoff code server-side, stores tokens in HttpOnly cookies, and removes the code URL. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(googleErrorUrl(request));

  try {
    const result = await exchangeGoogleCode(code);
    const returnUrl = sanitizeReturnUrl(result.returnUrl) ?? "/";
    const secure = process.env.NODE_ENV === "production";
    const response = NextResponse.redirect(new URL(returnUrl, request.url));

    response.cookies.set(SESSION_COOKIE_NAME, result.session.accessToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: result.session.expiresIn,
      priority: "high",
    });
    response.cookies.set(REFRESH_COOKIE_NAME, result.session.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/api/identity",
      maxAge: REFRESH_COOKIE_MAX_AGE_SECONDS,
      priority: "high",
    });

    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.redirect(googleErrorUrl(request));
  }
}
