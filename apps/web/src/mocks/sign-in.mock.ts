import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import type { AccountDto, SignInResultDto } from "@/types/account";
import { MOCK_PLATFORM_ROLE_COOKIE } from "./admin.mock";
import { findMockAccount } from "./mock-accounts";
import { writeMockCookie } from "./mock-utils";
import { MOCK_SESSION_ACCOUNT_KEY, MOCK_SESSION_VALUES } from "./session.mock";

export { MOCK_PASSWORD, MOCK_SIGN_IN_ACCOUNTS } from "./mock-accounts";

/** Token the mock CAPTCHA widget hands back once ticked. */
export const MOCK_CAPTCHA_TOKEN = "mock-captcha-token";

/** Wrong sign-ins in a row (this tab) after which the mock asks for a CAPTCHA, standing in for bot signals. */
export const MOCK_CAPTCHA_AFTER_FAILURES = 3;

const FAILURES_KEY = "tickeasy_mock_sign_in_failures";

function readFailures(): number {
  return Number(sessionStorage.getItem(FAILURES_KEY) ?? "0") || 0;
}

function writeFailures(count: number): void {
  sessionStorage.setItem(FAILURES_KEY, String(count));
}

/**
 * Sets the cookies the gateway would set on a new session: the session, and the platform role
 * read by the admin mocks.
 */
export function startMockSession(account: AccountDto, isPlatformAdmin: boolean): ApiResponse<SignInResultDto> {
  sessionStorage.setItem(MOCK_SESSION_ACCOUNT_KEY, JSON.stringify(account));
  writeMockCookie(SESSION_COOKIE_NAME, MOCK_SESSION_VALUES.active);
  writeMockCookie(MOCK_PLATFORM_ROLE_COOKIE, isPlatformAdmin ? "admin" : null);
  return {
    data: { account, platform_role_code: isPlatformAdmin ? "PLATFORM_ADMIN" : null },
    meta: {},
  };
}

/**
 * Mock of `POST /api/v1/sessions`.
 * - After `MOCK_CAPTCHA_AFTER_FAILURES` wrong attempts, answers `AUTH_CAPTCHA_REQUIRED` until a
 *   CAPTCHA token comes with the request (NFR06: CAPTCHA only when bot signals are seen).
 * - A wrong email or password answers `AUTH_INVALID_CREDENTIALS` without saying which one.
 * - A locked account answers `AUTH_ACCOUNT_LOCKED` (rule 2.3).
 * - An account whose email is not confirmed answers `AUTH_EMAIL_NOT_VERIFIED` (rule 2.1).
 */
export function mockSignIn(
  email: string,
  password: string,
  captchaToken: string | null,
): ApiResponse<SignInResultDto> {
  const failures = readFailures();
  if (failures >= MOCK_CAPTCHA_AFTER_FAILURES && captchaToken !== MOCK_CAPTCHA_TOKEN) {
    throw new ApiError(API_ERROR_CODES.captchaRequired, "CAPTCHA required", 403);
  }
  const entry = findMockAccount(email);
  if (!entry || password !== entry.password) {
    writeFailures(failures + 1);
    throw new ApiError(API_ERROR_CODES.invalidCredentials, "Invalid email or password", 401);
  }
  writeFailures(0);
  if (entry.account.status === "INACTIVE") {
    throw new ApiError(API_ERROR_CODES.accountLocked, "Account locked by platform admin", 403);
  }
  if (!entry.emailVerified) {
    throw new ApiError(API_ERROR_CODES.emailNotVerified, "Email not verified", 403);
  }
  return startMockSession(entry.account, entry.isPlatformAdmin);
}
