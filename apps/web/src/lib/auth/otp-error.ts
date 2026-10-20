import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";

/** Why an email code was refused, mapped to the `Auth.otp.errors` messages. */
export type OtpFailure =
  | { kind: "invalid"; remainingAttempts: number | null }
  | { kind: "expired" }
  | { kind: "attemptsExceeded" }
  | { kind: "failed" };

function readRemainingAttempts(details: unknown[]): number | null {
  const first = details[0];
  if (typeof first !== "object" || first === null || !("remaining_attempts" in first)) return null;
  const value = (first as { remaining_attempts: unknown }).remaining_attempts;
  return typeof value === "number" ? value : null;
}

/**
 * Classifies a failed code confirmation. An expired code or too many wrong attempts can only be
 * fixed by requesting a new code; a wrong code can be retyped.
 * @param error what the confirmation rejected with
 */
export function toOtpFailure(error: unknown): OtpFailure {
  if (!isApiError(error)) return { kind: "failed" };
  switch (error.code) {
    case API_ERROR_CODES.otpInvalid:
      return { kind: "invalid", remainingAttempts: readRemainingAttempts(error.details) };
    case API_ERROR_CODES.otpExpired:
      return { kind: "expired" };
    case API_ERROR_CODES.otpAttemptsExceeded:
      return { kind: "attemptsExceeded" };
    default:
      return { kind: "failed" };
  }
}

/** True when the current code is void and only "Gửi lại mã" helps. */
export function needsNewCode(failure: OtpFailure | null): boolean {
  return failure?.kind === "expired" || failure?.kind === "attemptsExceeded";
}
