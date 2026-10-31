import { API_BASE_URL } from "@/config/api";
import { API_ERROR_CODES, ApiError } from "./api-error";
import type { ApiErrorBody, ApiResponse } from "./types";

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as ApiErrorBody).error?.code === "string"
  );
}

/** Error shape the services actually send (`ApiResponse` in tickeasy-common): `{ success, code, message }`. */
function isServiceErrorBody(value: unknown): value is { code: string; message?: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    value.success === false &&
    "code" in value &&
    typeof value.code === "string"
  );
}

function isSuccessBody<TData, TMeta>(value: unknown): value is ApiResponse<TData, TMeta> {
  return typeof value === "object" && value !== null && "data" in value;
}

/**
 * Calls the API Gateway and unwraps the standard response envelope.
 * Session cookies are sent with every request so the gateway can authenticate the buyer.
 * @param path gateway path starting with `/api/v1`
 * @param init standard fetch options
 * @returns the parsed `{ data, meta }` envelope
 * @throws ApiError when the request fails, the gateway returns an error envelope,
 *   or the body does not follow the response standard
 */
export async function apiRequest<TData, TMeta = Record<string, never>>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResponse<TData, TMeta>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: { Accept: "application/json", ...init.headers },
    });
  } catch (cause) {
    // A cancelled request is not a failure: rethrow as-is so callers (React Query) can ignore it.
    if (init.signal?.aborted) throw cause;
    throw new ApiError(API_ERROR_CODES.network, String(cause), 0);
  }

  if (response.status === 204) {
    return { data: null as TData, meta: {} as TMeta };
  }

  const body: unknown = await response.json().catch((cause: unknown) => {
    if (init.signal?.aborted) throw cause;
    return null;
  });

  if (!response.ok) {
    if (isErrorBody(body)) {
      throw new ApiError(
        body.error.code,
        body.error.message,
        response.status,
        body.error.details,
      );
    }
    if (isServiceErrorBody(body)) {
      throw new ApiError(body.code, body.message ?? response.statusText, response.status);
    }
    throw new ApiError(API_ERROR_CODES.invalidResponse, response.statusText, response.status);
  }

  if (!isSuccessBody<TData, TMeta>(body)) {
    throw new ApiError(API_ERROR_CODES.invalidResponse, "Missing data envelope", response.status);
  }
  return body;
}
