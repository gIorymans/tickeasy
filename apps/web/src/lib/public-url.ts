import type { NextRequest } from "next/server";
import { SITE_URL } from "@/config/site";

/**
 * Builds an absolute URL on the public origin of the web app, for redirects sent by route handlers.
 * Under `next start` behind a proxy, `request.url` carries the server's own address
 * (`http://localhost:3000`), and Next does not rewrite the `Location` of route handler redirects,
 * so the configured `NEXT_PUBLIC_SITE_URL` wins. Without it (local dev) the request origin is used.
 * @param path path with optional query, starting with `/`
 * @param request incoming request, used when no public origin is configured
 */
export function publicUrl(path: string, request: NextRequest): URL {
  return new URL(path, SITE_URL ?? request.nextUrl.origin);
}
