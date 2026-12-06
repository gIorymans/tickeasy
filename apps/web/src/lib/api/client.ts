import { API_BASE_URL } from "@/config/api";
import { SESSION_REFRESH_PATH } from "@/lib/auth/session-cookie";
import { API_ERROR_CODES, ApiError } from "./api-error";
import type { ApiErrorBody, ApiResponse, GatewayErrorBody } from "./types";

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as ApiErrorBody).error?.code === "string"
  );
}

/** Error envelope the Spring services and the gateway return today (`ApiResponse` in common-core). */
function isGatewayErrorBody(value: unknown): value is GatewayErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as GatewayErrorBody).success === false &&
    typeof (value as GatewayErrorBody).code === "string"
  );
}

function isSuccessBody<TData, TMeta>(value: unknown): value is ApiResponse<TData, TMeta> {
  return typeof value === "object" && value !== null && "data" in value;
}

/**
 * Sends a request to the API Gateway with the session cookie, plus the development access token
 * when one is configured.
 * @throws ApiError `CLIENT_NETWORK_ERROR` when no response arrived; an aborted request rethrows as-is
 */
async function send(path: string, init: RequestInit, accept: string): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: accept,
        ...init.headers,
      },
    });
  } catch (cause) {
    // A cancelled request is not a failure: rethrow as-is so callers (React Query) can ignore it.
    if (init.signal?.aborted) throw cause;
    throw new ApiError(API_ERROR_CODES.network, String(cause), 0);
  }
}

/** The browser's pending session renewal, shared by every request that got a 401 meanwhile. */
let pendingRefresh: Promise<boolean> | null = null;

/**
 * Renews the session through the Web App (the refresh cookie never reaches the gateway host).
 * @returns true when new session cookies were set
 */
function refreshSession(): Promise<boolean> {
  pendingRefresh ??= fetch(SESSION_REFRESH_PATH, {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-Tickeasy-Client": "web" },
    cache: "no-store",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

/**
 * Sends the request; when the gateway answers 401 in the browser (the 15-minute access token
 * expired), renews the session once and repeats it, so the buyer is not sent to sign-in mid-task.
 */
async function sendWithRefresh(path: string, init: RequestInit, accept: string): Promise<Response> {
  const response = await send(path, init, accept);
  if (response.status !== 401 || typeof window === "undefined") return response;
  if (!(await refreshSession())) return response;
  if (init.signal?.aborted) return response;
  return send(path, init, accept);
}

/** Turns a non-2xx response into an `ApiError` carrying the gateway error code when present. */
async function toApiError(response: Response, signal?: AbortSignal | null): Promise<ApiError> {
  const body: unknown = await response.json().catch((cause: unknown) => {
    if (signal?.aborted) throw cause;
    return null;
  });
  if (isErrorBody(body)) {
    return new ApiError(body.error.code, body.error.message, response.status, body.error.details);
  }
  if (isGatewayErrorBody(body)) {
    return new ApiError(
      body.code,
      body.message ?? response.statusText,
      response.status,
      Array.isArray(body.details) ? body.details : [],
    );
  }
  return new ApiError(API_ERROR_CODES.invalidResponse, response.statusText, response.status);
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
  const response = await sendWithRefresh(path, init, "application/json");

  if (response.status === 204) {
    return { data: null as TData, meta: {} as TMeta };
  }
  if (!response.ok) throw await toApiError(response, init.signal);

  const body: unknown = await response.json().catch((cause: unknown) => {
    if (init.signal?.aborted) throw cause;
    return null;
  });
  if (!isSuccessBody<TData, TMeta>(body)) {
    throw new ApiError(API_ERROR_CODES.invalidResponse, "Missing data envelope", response.status);
  }
  // The gateway envelope has no `meta`; callers always read one.
  return { ...body, meta: body.meta ?? ({} as TMeta) };
}

/**
 * Reads a Server-Sent Events stream from the API Gateway with the session cookie. Uses `fetch`
 * rather than `EventSource` so a refused stream (404, 503) surfaces its gateway error code.
 * @param path gateway path starting with `/api/v1`
 * @param onMessage called with the parsed JSON `data` of every event, in order
 * @param signal closes the stream
 * @returns once the gateway closes the stream
 * @throws ApiError when the stream is refused, the connection drops, or an event is not JSON
 */
export async function apiEventStream<TData>(
  path: string,
  onMessage: (data: TData) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await sendWithRefresh(path, { signal }, "text/event-stream");
  if (!response.ok) throw await toApiError(response, signal);
  if (!response.body) {
    throw new ApiError(API_ERROR_CODES.invalidResponse, "Missing event stream body", response.status);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += value.replace(/\r\n?/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        const data = buffer
          .slice(0, boundary)
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n");
        buffer = buffer.slice(boundary + 2);
        // Events without data (comments, keep-alives) carry nothing to apply.
        if (data) {
          try {
            onMessage(JSON.parse(data) as TData);
          } catch (cause) {
            throw new ApiError(API_ERROR_CODES.invalidResponse, `Unreadable event: ${String(cause)}`, response.status);
          }
        }
        boundary = buffer.indexOf("\n\n");
      }
    }
  } catch (cause) {
    if (signal.aborted || cause instanceof ApiError) throw cause;
    // The connection dropped mid-stream; callers treat it like a request that never arrived.
    throw new ApiError(API_ERROR_CODES.network, String(cause), 0);
  } finally {
    reader.releaseLock();
  }
}
