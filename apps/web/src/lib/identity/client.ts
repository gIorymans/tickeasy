import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiErrorBody, GatewayErrorBody } from "@/lib/api/types";

/**
 * Standard flat envelope returned by Tickeasy Spring Boot services (`ApiResponse` in common-core).
 */
export interface FlatApiResponse<TData> {
  success: boolean;
  code?: string | null;
  message?: string | null;
  data: TData;
}

function isGatewayErrorBody(value: unknown): value is GatewayErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as GatewayErrorBody).success === false &&
    typeof (value as GatewayErrorBody).code === "string"
  );
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as ApiErrorBody).error?.code === "string"
  );
}

/**
 * Normalizes an API path to the same-origin BFF endpoint `/api/identity/...`.
 * Strips any leading `/api/v1/` or `/api/identity/` to avoid path duplication,
 * while preserving query parameters.
 */
export function normalizeIdentityBffPath(path: string): string {
  const [pathname, search] = path.trim().split("?");
  let clean = pathname.replace(/^\/+/, "");

  if (clean.startsWith("api/identity/")) {
    clean = clean.slice("api/identity/".length);
  } else if (clean.startsWith("api/v1/")) {
    clean = clean.slice("api/v1/".length);
  }

  const queryPart = search ? `?${search}` : "";
  return `/api/identity/${clean}${queryPart}`;
}

/**
 * Client transport for Identity operations going through the same-origin Next.js BFF.
 * Carries CSRF boundary header (`X-Tickeasy-Client: web`), relies on HttpOnly cookies,
 * and adapts flat ApiResponse envelopes from the Identity service.
 *
 * @param path endpoint path (e.g. "/sessions", "/accounts/me", "/api/v1/accounts/me")
 * @param init standard fetch options
 * @returns FlatApiResponse<TData>
 * @throws ApiError when the request fails, the BFF returns an error, or the response cannot be parsed
 */
export async function identityApiRequest<TData>(
  path: string,
  init: RequestInit = {},
): Promise<FlatApiResponse<TData>> {
  const bffPath = normalizeIdentityBffPath(path);

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Tickeasy-Client", "web");

  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!isFormData && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(bffPath, {
      ...init,
      credentials: "same-origin",
      headers,
    });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError(API_ERROR_CODES.network, String(cause), 0);
  }

  if (response.status === 204) {
    return { success: true, data: null as TData };
  }

  const body: unknown = await response.json().catch((cause: unknown) => {
    if (init.signal?.aborted) throw cause;
    return null;
  });

  if (!response.ok) {
    if (isGatewayErrorBody(body)) {
      throw new ApiError(body.code, body.message ?? response.statusText, response.status);
    }
    if (isApiErrorBody(body)) {
      throw new ApiError(body.error.code, body.error.message, response.status, body.error.details);
    }
    throw new ApiError(API_ERROR_CODES.invalidResponse, response.statusText, response.status);
  }

  if (body && typeof body === "object" && ("data" in body || "success" in body)) {
    const flat = body as Partial<FlatApiResponse<TData>>;
    return {
      success: flat.success ?? true,
      code: flat.code ?? null,
      message: flat.message ?? null,
      data: ("data" in flat ? flat.data : null) as TData,
    };
  }

  return {
    success: true,
    data: body as TData,
  };
}

/**
 * Convenience helper returning unwrapped `data` from `identityApiRequest`.
 */
export async function identityDataRequest<TData>(
  path: string,
  init: RequestInit = {},
): Promise<TData> {
  const envelope = await identityApiRequest<TData>(path, init);
  return envelope.data;
}
