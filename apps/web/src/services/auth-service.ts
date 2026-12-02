import { IDENTITY_API_PATHS } from "@/config/identity";
import { identityDataRequest } from "@/lib/identity/client";
import type {
  EmailCodeChallenge,
  IdentitySignInResultDto,
  PasswordResetInput,
  RegistrationInput,
  SignInResult,
} from "@/types/account";
import { toIdentitySignInResult } from "./session-service";

const OTP_RESEND_AFTER_SECONDS = 60;
const OTP_EXPIRES_IN_SECONDS = 600;

function toChallenge(
  email: string,
  dto: { expiresInSeconds?: number },
): EmailCodeChallenge {
  return {
    email,
    resendAfterSeconds: OTP_RESEND_AFTER_SECONDS,
    expiresInSeconds: dto.expiresInSeconds ?? OTP_EXPIRES_IN_SECONDS,
  };
}

function postJson<TData>(path: string, body: unknown) {
  return identityDataRequest<TData>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * Creates an account with email and password and sends the email code that activates it
 * (business rule 2.1). The gateway stores the accepted versions of the terms of use and the
 * personal data policy with the time of acceptance.
 * @throws ApiError `AUTH_EMAIL_ALREADY_EXISTS` when the email already has an account, or when the call failed
 */
export async function registerWithEmail(input: RegistrationInput): Promise<EmailCodeChallenge> {
  const email = input.email.trim();
  const response =
    await postJson<{ email: string; verificationRequired: boolean; expiresInSeconds: number }>(
      IDENTITY_API_PATHS.registrations,
      {
        fullName: input.fullName.trim(),
        displayName: input.fullName.trim(),
        email,
        password: input.password,
        termsAccepted: input.acceptedTerms,
        termsVersion: "v1.0",
      },
    );
  return toChallenge(email, response);
}

/**
 * Sends a new activation code to an account that has not confirmed its email; the previous code
 * stops working.
 * @throws ApiError when the gateway refuses (e.g. pending registration expired or rate-limited)
 */
export async function sendEmailVerificationCode(email: string): Promise<EmailCodeChallenge> {
  const response = await postJson<{ email: string; expiresInSeconds: number }>(
    IDENTITY_API_PATHS.emailVerifications,
    { email, purpose: "REGISTRATION" },
  );
  return toChallenge(email, response);
}

/**
 * Confirms the activation code; the account becomes active and the gateway starts a session.
 * @throws ApiError `AUTH_OTP_INVALID_OR_EXPIRED`, `AUTH_OTP_MAX_ATTEMPTS`, or when the call failed
 */
export async function confirmEmailVerification(email: string, code: string): Promise<SignInResult> {
  const response = await postJson<IdentitySignInResultDto>(
    IDENTITY_API_PATHS.emailVerificationsConfirm,
    { email, otp: code },
  );
  return toIdentitySignInResult(response);
}

/**
 * Sends a password reset code. The answer is the same whether or not the email has an account.
 * @throws ApiError when the call failed
 */
export async function requestPasswordReset(email: string): Promise<EmailCodeChallenge> {
  const trimmed = email.trim();
  await postJson<{ message: string }>(IDENTITY_API_PATHS.passwordResets, { email: trimmed });
  return toChallenge(trimmed, {});
}

/**
 * Sets a new password with the reset code. The gateway signs the account out of every other
 * session (rule 2.1).
 * @throws ApiError for a wrong, expired or exhausted code, or when the call failed
 */
export async function confirmPasswordReset(input: PasswordResetInput): Promise<void> {
  await postJson<{ passwordReset: boolean }>(IDENTITY_API_PATHS.passwordResetsConfirm, {
    email: input.email,
    otp: input.code,
    newPassword: input.newPassword,
  });
}

/**
 * Starts Google sign-in or sign-up. The browser leaves for Google through the same-origin BFF
 * route and comes back to `returnPath` with the session set.
 * @param returnPath locale-aware, same-origin path to open afterwards
 * @param acceptedTerms true on the sign-up screen, where the terms were accepted first; a new
 *   account is only created with it (rule 2.1)
 */
export async function startGoogleSignIn(
  returnPath: string,
  acceptedTerms: boolean,
): Promise<null> {
  const query = new URLSearchParams({ return_url: returnPath });
  if (acceptedTerms) query.set("accepted_terms", "true");
  // The same-origin route keeps the OAuth exchange and resulting tokens on the server.
  const authorizationUrl = new URL(`/api/identity/oauth/google/start?${query}`, window.location.origin);
  window.location.assign(authorizationUrl.href);
  return null;
}
