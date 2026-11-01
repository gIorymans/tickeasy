import "server-only";

import { API_BASE_URL } from "@/config/api";

const AUTHORIZATION_PATH = "/api/v1/oauth/google/authorization";
const EXCHANGE_PATH = "/api/v1/oauth/google/exchange";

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

function gatewayBaseUrl(): string {
  const configured = process.env.IDENTITY_GATEWAY_URL ?? API_BASE_URL;
  if (!configured) throw new Error("Identity Gateway URL is not configured");
  return configured.replace(/\/$/, "");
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
