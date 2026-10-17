/** Error codes the web app reacts to. Codes follow the `<MODULE>_<REASON>` convention. */
export const API_ERROR_CODES = {
  unauthenticated: "AUTH_UNAUTHENTICATED",
  sessionExpired: "AUTH_SESSION_EXPIRED",
  sessionRevoked: "AUTH_SESSION_REVOKED",
  accountLocked: "AUTH_ACCOUNT_LOCKED",
  network: "CLIENT_NETWORK_ERROR",
  invalidResponse: "CLIENT_INVALID_RESPONSE",
} as const;

/** Raised for any non-2xx gateway response or transport failure. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown[];

  constructor(code: string, message: string, status: number, details: unknown[] = []) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
