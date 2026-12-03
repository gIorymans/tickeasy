import type { NextRequest } from "next/server";
import { forwardToIdentityGateway } from "@/lib/identity/bff-server";

/**
 * Development-only bridge to the API Gateway: forwards browser calls with the signed-in session
 * (HttpOnly cookies set by the Identity BFF), with the same refresh-and-retry as the BFF.
 * A guest call goes out without a token. See apps/web/.env.example.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const notFound = () => new Response(null, { status: 404 });

async function forward(request: NextRequest, { params }: RouteContext<"/api/dev-gateway/[...path]">): Promise<Response> {
  // Closed unless explicitly enabled outside production, and never reachable from another machine or site.
  if (process.env.NODE_ENV === "production" || process.env.DEV_GATEWAY_PROXY_ENABLED !== "true") return notFound();
  if (!LOOPBACK_HOSTS.has(request.nextUrl.hostname)) return notFound();
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) return notFound();

  const { path } = await params;
  if (path[0] !== "api" || path[1] !== "v1") return notFound();

  return forwardToIdentityGateway(request, path);
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
