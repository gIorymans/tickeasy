import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";

/** Why the gateway ended a buyer session (business rule 2.1 and 2.3). */
export type SessionEndReason = "expired" | "revoked" | "locked";

const SESSION_END_REASONS: readonly SessionEndReason[] = ["expired", "revoked", "locked"];

const REASON_BY_ERROR_CODE: Record<string, SessionEndReason> = {
  [API_ERROR_CODES.sessionExpired]: "expired",
  [API_ERROR_CODES.sessionRevoked]: "revoked",
  [API_ERROR_CODES.accountLocked]: "locked",
};

/**
 * Maps an API failure to a session end reason.
 * @returns the reason, or null when the error is not about an ended session
 */
export function getSessionEndReason(error: unknown): SessionEndReason | null {
  if (!isApiError(error)) return null;
  return REASON_BY_ERROR_CODE[error.code] ?? null;
}

/** Narrows an untrusted query value to a known reason. */
export function parseSessionEndReason(value: string | null | undefined): SessionEndReason | null {
  return SESSION_END_REASONS.find((reason) => reason === value) ?? null;
}
