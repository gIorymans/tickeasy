import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { EmailCodeChallengeDto, SignInResultDto } from "@/types/account";
import { findMockAccount, findMockGoogleAccount, saveMockAccount } from "./mock-accounts";
import { startMockSession } from "./sign-in.mock";

/**
 * Mocks of sign-up, email codes, password reset and Google sign-in. Codes live in sessionStorage.
 * - Code that is accepted: `123456`.
 * - Code that is always past its validity: `000000`.
 * - Any other code counts as wrong; the 5th wrong code voids it until a new one is sent.
 */
export const MOCK_EMAIL_OTP = "123456";
export const MOCK_EXPIRED_EMAIL_OTP = "000000";
export const MOCK_OTP_MAX_ATTEMPTS = 5;

const OTP_RESEND_SECONDS = 60;
const OTP_VALID_SECONDS = 300;
const CODES_KEY = "tickeasy_mock_email_codes";

type CodePurpose = "verify-email" | "reset-password";

interface StoredCode {
  expiresAt: number;
  attemptsLeft: number;
}

type CodeStore = Record<string, StoredCode>;

const codeKey = (purpose: CodePurpose, email: string) => `${purpose}:${email.trim().toLowerCase()}`;

function readCodes(): CodeStore {
  try {
    return JSON.parse(sessionStorage.getItem(CODES_KEY) ?? "{}") as CodeStore;
  } catch {
    // A hand-edited value only drops the pending codes.
    return {};
  }
}

function writeCode(key: string, code: StoredCode | null): void {
  const codes = readCodes();
  if (code) codes[key] = code;
  else delete codes[key];
  sessionStorage.setItem(CODES_KEY, JSON.stringify(codes));
}

function issueCode(purpose: CodePurpose, email: string): ApiResponse<EmailCodeChallengeDto> {
  writeCode(codeKey(purpose, email), {
    expiresAt: Date.now() + OTP_VALID_SECONDS * 1_000,
    attemptsLeft: MOCK_OTP_MAX_ATTEMPTS,
  });
  return {
    data: { resend_after_seconds: OTP_RESEND_SECONDS, expires_in_seconds: OTP_VALID_SECONDS },
    meta: {},
  };
}

/**
 * Checks a code the way the Identity service would.
 * @throws ApiError `IDENTITY_OTP_EXPIRED`, `IDENTITY_OTP_ATTEMPTS_EXCEEDED`, or
 *   `IDENTITY_OTP_INVALID` with `details[0].remaining_attempts`
 */
function consumeCode(purpose: CodePurpose, email: string, code: string): void {
  const key = codeKey(purpose, email);
  const stored = readCodes()[key];
  if (!stored || stored.attemptsLeft <= 0) {
    if (stored) {
      throw new ApiError(API_ERROR_CODES.otpAttemptsExceeded, "Too many wrong codes", 429);
    }
    throw new ApiError(API_ERROR_CODES.otpExpired, "No pending code", 410);
  }
  if (code === MOCK_EXPIRED_EMAIL_OTP || Date.now() > stored.expiresAt) {
    throw new ApiError(API_ERROR_CODES.otpExpired, "Code expired", 410);
  }
  if (code !== MOCK_EMAIL_OTP) {
    const attemptsLeft = stored.attemptsLeft - 1;
    writeCode(key, { ...stored, attemptsLeft });
    if (attemptsLeft <= 0) {
      throw new ApiError(API_ERROR_CODES.otpAttemptsExceeded, "Too many wrong codes", 429);
    }
    throw new ApiError(API_ERROR_CODES.otpInvalid, "Wrong code", 422, [
      { remaining_attempts: attemptsLeft },
    ]);
  }
  writeCode(key, null);
}

/**
 * Mock of `POST /api/v1/registrations`: creates an account waiting for its email code and sends
 * the code. An email that already has an active account answers `IDENTITY_EMAIL_TAKEN` (rule 2.1);
 * a sign-up that never confirmed its code is replaced.
 */
export function mockRegister(
  fullName: string,
  email: string,
  password: string,
): ApiResponse<EmailCodeChallengeDto> {
  if (findMockAccount(email)?.emailVerified) {
    throw new ApiError(API_ERROR_CODES.emailTaken, "Email already registered", 409);
  }
  const normalizedEmail = email.trim().toLowerCase();
  saveMockAccount({
    password,
    isPlatformAdmin: false,
    emailVerified: false,
    account: {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      display_name: fullName,
      full_name: fullName,
      phone: null,
      avatar_url: null,
      status: "ACTIVE",
    },
  });
  return issueCode("verify-email", normalizedEmail);
}

/** Mock of `POST /api/v1/email-verifications`: sends a new code, voiding the previous one. */
export function mockSendEmailVerification(email: string): ApiResponse<EmailCodeChallengeDto> {
  return issueCode("verify-email", email);
}

/** Mock of `POST /api/v1/email-verifications/confirm`: activates the account and signs it in. */
export function mockConfirmEmailVerification(email: string, code: string): ApiResponse<SignInResultDto> {
  consumeCode("verify-email", email, code);
  const entry = findMockAccount(email);
  if (!entry) throw new ApiError(API_ERROR_CODES.otpExpired, "No pending account", 410);
  saveMockAccount({ ...entry, emailVerified: true });
  return startMockSession(entry.account, entry.isPlatformAdmin);
}

/**
 * Mock of `POST /api/v1/password-resets`. Always answers the same way, so the screen cannot be
 * used to find out which emails have an account.
 */
export function mockRequestPasswordReset(email: string): ApiResponse<EmailCodeChallengeDto> {
  return issueCode("reset-password", email);
}

/**
 * Mock of `POST /api/v1/password-resets/confirm`: sets the new password. The gateway also revokes
 * every other session of the account (rule 2.1).
 */
export function mockConfirmPasswordReset(
  email: string,
  code: string,
  newPassword: string,
): ApiResponse<null> {
  const entry = findMockAccount(email);
  if (!entry) {
    // No account means no code was ever sent, so every code is wrong.
    throw new ApiError(API_ERROR_CODES.otpInvalid, "Wrong code", 422);
  }
  consumeCode("reset-password", email, code);
  saveMockAccount({ ...entry, password: newPassword });
  return { data: null, meta: {} };
}

/** Stands in for the round trip to Google: signs in the mock Google account (email verified by Google). */
export function mockGoogleSignIn(): ApiResponse<SignInResultDto> {
  const account = findMockGoogleAccount();
  if (!account) throw new ApiError(API_ERROR_CODES.invalidCredentials, "Account deleted", 401);
  return startMockSession(account, false);
}
