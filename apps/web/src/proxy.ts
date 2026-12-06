import { NextResponse, type NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { matchesPathPrefix, PROTECTED_PATH_PREFIXES } from "@/config/routes";
import { routing } from "@/i18n/routing";
import { buildLoginPath } from "@/lib/auth/return-url";
import { SESSION_COOKIE_NAME, SESSION_REFRESH_PATH } from "@/lib/auth/session-cookie";

const handleI18nRouting = createIntlMiddleware(routing);

/** Splits `/en/orders` into `{ locale: "en", pathname: "/orders" }`; vi paths have no prefix. */
function splitLocale(pathname: string): { locale: string | null; pathname: string } {
  const [, firstSegment] = pathname.split("/");
  const locale = routing.locales.find((item) => item === firstSegment) ?? null;
  if (!locale) return { locale: null, pathname };
  const rest = pathname.slice(locale.length + 1);
  return { locale, pathname: rest === "" ? "/" : rest };
}

/**
 * Locale routing plus the sign-in guard: buyers without a session cookie who open
 * a protected page are sent to sign-in with a `returnUrl` back to that page.
 * The gateway still validates the session on every API call.
 */
export default function proxy(request: NextRequest) {
  const { locale, pathname } = splitLocale(request.nextUrl.pathname);
  const isProtected = PROTECTED_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix));

  if (isProtected && !request.cookies.has(SESSION_COOKIE_NAME)) {
    const search = new URLSearchParams(request.nextUrl.search);
    search.delete("_rsc");
    const query = search.size > 0 ? `?${search}` : "";
    const localePrefix = locale && locale !== routing.defaultLocale ? `/${locale}` : "";
    const loginPath = `${localePrefix}${buildLoginPath(`${pathname}${query}`)}`;
    // The access cookie expires with its 15-minute token; the refresh cookie (readable only under
    // /api) may still hold the session. Renew it there and come back, or land on sign-in.
    const refreshUrl = new URL(SESSION_REFRESH_PATH, request.url);
    refreshUrl.searchParams.set("next", `${request.nextUrl.pathname}${query}`);
    refreshUrl.searchParams.set("login", loginPath);
    return NextResponse.redirect(refreshUrl);
  }

  return handleI18nRouting(request);
}

export const config = {
  // Skip API routes, Next internals and files with an extension (images, fonts, favicon).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
