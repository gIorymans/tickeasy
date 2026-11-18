import type { NextRequest } from "next/server";

/**
 * Development-only bridge from the fake checkout page (`/dev/fake-provider/pay/{id}`) to the Payment
 * service dev endpoint, which plays the gateway callback for a FAKE_PROVIDER transaction. That
 * endpoint is internal and never routed by the API Gateway, so the browser cannot reach it directly.
 * Same guards as the dev gateway proxy; see apps/web/.env.example for its configuration.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const DEV_RESULT_PATH = "/api/v1/internal/dev/fake-provider/payment-results";
const DEFAULT_PAYMENT_URL = "http://localhost:8084";

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ success: false, status, code, message }, { status });
}

export async function POST(request: NextRequest): Promise<Response> {
  if (process.env.NODE_ENV === "production" || process.env.DEV_GATEWAY_PROXY_ENABLED !== "true") {
    return new Response(null, { status: 404 });
  }
  if (!LOOPBACK_HOSTS.has(request.nextUrl.hostname)) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.nextUrl.host) return new Response(null, { status: 404 });

  const paymentUrl = (process.env.DEV_PAYMENT_URL ?? DEFAULT_PAYMENT_URL).replace(/\/$/, "");
  let upstream: Response;
  try {
    upstream = await fetch(`${paymentUrl}${DEV_RESULT_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: await request.text(),
      cache: "no-store",
    });
  } catch (cause) {
    return errorResponse(502, "DEV_PAYMENT_UNREACHABLE", String(cause));
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" },
  });
}
