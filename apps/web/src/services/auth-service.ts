import { API_BASE_URL, API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import {
  mockConfirmEmailVerification,
  mockConfirmPasswordReset,
  mockGoogleSignIn,
  mockRegister,
  mockRequestPasswordReset,
  mockSendEmailVerification,
} from "@/mocks/auth.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  EmailCodeChallenge,
  EmailCodeChallengeDto,
  PasswordResetInput,
  RegistrationInput,
  SignInResult,
  SignInResultDto,
} from "@/types/account";
import { toSignInResult } from "./session-service";

function toChallenge(email: string, dto: EmailCodeChallengeDto): EmailCodeChallenge {
  return {
    email,
    resendAfterSeconds: dto.resend_after_seconds,
    expiresInSeconds: dto.expires_in_seconds,
  };
}

function postJson<TData>(path: string, body: unknown) {
  return apiRequest<TData>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Creates an account with email and password and sends the email code that activates it
 * (business rule 2.1). The gateway stores the accepted versions of the terms of use and the
 * personal data policy with the time of acceptance.
 * @throws ApiError `IDENTITY_EMAIL_TAKEN` when the email already has an account, or when the call failed
 */
export async function registerWithEmail(input: RegistrationInput): Promise<EmailCodeChallenge> {
  const email = input.email.trim();
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockRegister(input.fullName.trim(), email, input.password))
    : await postJson<EmailCodeChallengeDto>(API_PATHS.registrations, {
        full_name: input.fullName.trim(),
        email,
        password: input.password,
        accepted_terms: input.acceptedTerms,
      });
  return toChallenge(email, response.data);
}

/**
 * Sends a new activation code to an account that has not confirmed its email; the previous code
 * stops working.
 * @throws ApiError when the gateway refuses (e.g. asked again before the wait is over)
 */
export async function sendEmailVerificationCode(email: string): Promise<EmailCodeChallenge> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSendEmailVerification(email))
    : await postJson<EmailCodeChallengeDto>(API_PATHS.emailVerifications, { email });
  return toChallenge(email, response.data);
}

/**
 * Confirms the activation code; the account becomes active and the gateway starts a session.
 * @throws ApiError `IDENTITY_OTP_INVALID` (with `remaining_attempts`), `IDENTITY_OTP_EXPIRED`,
 *   `IDENTITY_OTP_ATTEMPTS_EXCEEDED`, or when the call failed
 */
export async function confirmEmailVerification(email: string, code: string): Promise<SignInResult> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockConfirmEmailVerification(email, code))
    : await postJson<SignInResultDto>(API_PATHS.emailVerificationsConfirm, { email, code });
  return toSignInResult(response.data);
}

/**
 * Sends a password reset code. The answer is the same whether or not the email has an account.
 * @throws ApiError when the call failed
 */
export async function requestPasswordReset(email: string): Promise<EmailCodeChallenge> {
  const trimmed = email.trim();
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockRequestPasswordReset(trimmed))
    : await postJson<EmailCodeChallengeDto>(API_PATHS.passwordResets, { email: trimmed });
  return toChallenge(trimmed, response.data);
}

/**
 * Sets a new password with the reset code. The gateway signs the account out of every other
 * session (rule 2.1).
 * @throws ApiError for a wrong, expired or exhausted code, or when the call failed
 */
export async function confirmPasswordReset(input: PasswordResetInput): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockConfirmPasswordReset(input.email, input.code, input.newPassword));
    return;
  }
  await postJson<null>(API_PATHS.passwordResetsConfirm, {
    email: input.email,
    code: input.code,
    new_password: input.newPassword,
  });
}

/**
 * Starts Google sign-in or sign-up. In production the browser leaves for Google and comes back to
 * `returnPath` with the session set, so the promise resolves to null and the page stays as is.
 * Mock mode signs in the mock Google account right away and returns it.
 * @param returnPath locale-aware, same-origin path to open afterwards
 * @param acceptedTerms true on the sign-up screen, where the terms were accepted first; a new
 *   account is only created with it (rule 2.1)
 */
export async function startGoogleSignIn(
  returnPath: string,
  acceptedTerms: boolean,
): Promise<SignInResult | null> {
  if (IS_MOCK_API) {
    const response = await withMockLatency(mockGoogleSignIn);
    return toSignInResult(response.data);
  }
  const query = new URLSearchParams({ return_url: returnPath });
  if (acceptedTerms) query.set("accepted_terms", "true");
  // The gateway lives on its own origin (API_BASE_URL is always set outside mock mode).
  const authorizationUrl = new URL(`${API_PATHS.googleAuthorization}?${query}`, API_BASE_URL);
  window.location.assign(authorizationUrl.href);
  return null;
}
