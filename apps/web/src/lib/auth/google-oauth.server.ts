import "server-only";

import { IDENTITY_API_PATHS, IDENTITY_GATEWAY_URL } from "@/config/identity";

const AUTHORIZATION_PATH = IDENTITY_API_PATHS.googleAuthorization;
const EXCHANGE_PATH = IDENTITY_API_PATHS.googleExchange;

interface GatewayEnvelope<TData> {
  success: boolean;
  data: TData;
}

interface GoogleAuthorizationData {
  authorizationUrl: string;
}

interface GoogleSessionData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface GoogleExchangeData {
  session: GoogleSessionData;
  returnUrl: string;
}

/**
 * Calls the Gateway directly, like the other Identity BFF routes. The browser-facing dev proxy
 * rejects server-side POSTs because they carry no Origin header (CSRF guard).
 */
function gatewayBaseUrl(): string {
  if (!IDENTITY_GATEWAY_URL) throw new Error("Identity Gateway URL is not configured");
  return IDENTITY_GATEWAY_URL;
}

async function readEnvelope<TData>(response: Response): Promise<TData> {
  const body: unknown = await response.json().catch(() => null);
  if (
    !response.ok ||
    typeof body !== "object" ||
    body === null ||
    !("data" in body) ||
    (body as Partial<GatewayEnvelope<TData>>).data === undefined
  ) {
    throw new Error("Identity Gateway returned an invalid response");
  }
  return (body as GatewayEnvelope<TData>).data;
}

/** Requests a Google authorization URL without exposing the Gateway response to browser code. */
export async function requestGoogleAuthorization(returnUrl: string): Promise<string> {
  const query = new URLSearchParams({ returnUrl });
  const response = await fetch(`${gatewayBaseUrl()}${AUTHORIZATION_PATH}?${query}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  const data = await readEnvelope<GoogleAuthorizationData>(response);
  return data.authorizationUrl;
}

/**
 * Whether an access token just issued by Identity carries the platform admin role (claim `roles`).
 * Only picks the page to open after Google sign-in: the token came straight from the Gateway over
 * the server-side call, and the admin area and the Gateway still check the role themselves.
 * @param accessToken JWT from the Google exchange
 */
export function hasPlatformAdminRole(accessToken: string): boolean {
  try {
    const payload: unknown = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8"));
    const roles = (payload as { roles?: unknown } | null)?.roles;
    return Array.isArray(roles) && roles.includes("PLATFORM_ADMIN");
  } catch {
    return false;
  }
}

/** Exchanges the one-time handoff code from the Identity service on the server only. */
export async function exchangeGoogleCode(code: string): Promise<GoogleExchangeData> {
  const response = await fetch(`${gatewayBaseUrl()}${EXCHANGE_PATH}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code }),
  });
  return readEnvelope<GoogleExchangeData>(response);
}
