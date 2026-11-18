import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { IS_IDENTITY_MOCK } from "@/config/identity";
import { forwardToIdentityGateway } from "@/lib/identity/bff-server";

/**
 * Development-only bridge to the API Gateway: forwards browser calls with the signed-in session
 * when Identity is real (`NEXT_PUBLIC_IDENTITY_MOCK=false`), otherwise with an access token signed
 * with the dev secret for the `DEV_GATEWAY_*` account. See apps/web/.env.example.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** Request headers worth forwarding; identity headers from the browser never pass. */
const FORWARDED_REQUEST_HEADERS = ["accept", "accept-language", "content-type", "idempotency-key"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "location"];
const TOKEN_LIFETIME_SECONDS = 300;

const base64Url = (value: string) => Buffer.from(value).toString("base64url");

function signToken(secret: string, userId: string, role: string, organizationId: string | undefined): string {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: userId, role, ...(organizationId ? { orgId: organizationId } : {}), iat: now, exp: now + TOKEN_LIFETIME_SECONDS };
  const content = `${base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64Url(JSON.stringify(claims))}`;
  return `${content}.${createHmac("sha256", secret).update(content).digest("base64url")}`;
}

/** Same envelope as the services, so `apiRequest` reports it like any gateway error. */
function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ success: false, status, code, message }, { status });
}

const notFound = () => new Response(null, { status: 404 });

async function forward(request: NextRequest, { params }: RouteContext<"/api/dev-gateway/[...path]">): Promise<Response> {
  // Closed unless explicitly enabled outside production, and never reachable from another machine or site.
  if (process.env.NODE_ENV === "production" || process.env.DEV_GATEWAY_PROXY_ENABLED !== "true") return notFound();
  if (!LOOPBACK_HOSTS.has(request.nextUrl.hostname)) return notFound();
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) return notFound();

  const { path } = await params;
  if (path[0] !== "api" || path[1] !== "v1") return notFound();

  // Real sign-in: send the buyer's own session (HttpOnly cookies set by the Identity BFF), with the
  // same refresh-and-retry as the BFF. A guest call goes out without a token.
  if (!IS_IDENTITY_MOCK) return forwardToIdentityGateway(request, path);

  const { DEV_GATEWAY_URL: gatewayUrl, DEV_GATEWAY_JWT_SECRET: secret, DEV_GATEWAY_USER_ID: userId, DEV_GATEWAY_ROLE: role, DEV_GATEWAY_ORG_ID: organizationId } = process.env;
  if (!gatewayUrl || !secret || !userId || !role) return errorResponse(500, "DEV_GATEWAY_NOT_CONFIGURED", "Missing DEV_GATEWAY_* settings in .env.local");

  const headers = new Headers({ Authorization: `Bearer ${signToken(secret, userId, role, organizationId)}` });
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const target = `${gatewayUrl.replace(/\/$/, "")}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let upstream: Response;
  try {
    upstream = await fetch(target, { method: request.method, headers, body: hasBody ? await request.arrayBuffer() : undefined, redirect: "manual", cache: "no-store" });
  } catch (cause) {
    return errorResponse(502, "DEV_GATEWAY_UNREACHABLE", String(cause));
  }

  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
