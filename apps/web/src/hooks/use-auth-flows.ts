"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { resolvePostLoginPath } from "@/lib/auth/return-url";
import {
  confirmEmailVerification,
  confirmPasswordReset,
  registerWithEmail,
  requestPasswordReset,
  sendEmailVerificationCode,
  startGoogleSignIn,
} from "@/services/auth-service";
import type { PasswordResetInput, RegistrationInput } from "@/types/account";
import { useCompleteSignIn } from "./use-complete-sign-in";

/** Creates an account with email and password; resolves to the activation code just sent. */
export function useRegister() {
  return useMutation({ mutationFn: (input: RegistrationInput) => registerWithEmail(input) });
}

/** Sends (or sends again) the activation code of an account. */
export function useSendEmailCode() {
  return useMutation({ mutationFn: (email: string) => sendEmailVerificationCode(email) });
}

/**
 * Confirms the activation code, then continues to `returnUrl` with the new session.
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useConfirmEmailCode(returnUrl: string | null) {
  const completeSignIn = useCompleteSignIn(returnUrl);
  return useMutation({
    mutationFn: ({ email, code }: { email: string; code: string }) => confirmEmailVerification(email, code),
    onSuccess: completeSignIn,
  });
}

/** Sends a password reset code. */
export function useRequestPasswordReset() {
  return useMutation({ mutationFn: (email: string) => requestPasswordReset(email) });
}

/** Sets a new password with the reset code. */
export function useConfirmPasswordReset() {
  return useMutation({ mutationFn: (input: PasswordResetInput) => confirmPasswordReset(input) });
}

/**
 * Google sign-in or sign-up. In production the browser leaves for Google, so the mutation stays
 * pending; mock mode signs in at once and continues to `returnUrl`.
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useGoogleSignIn(returnUrl: string | null) {
  const locale = useLocale();
  const completeSignIn = useCompleteSignIn(returnUrl);
  return useMutation({
    mutationFn: ({ acceptedTerms }: { acceptedTerms: boolean }) => {
      // Google brings the browser back to a full URL, so the locale prefix must be part of it.
      const returnPath = getPathname({ href: resolvePostLoginPath(returnUrl, false), locale });
      return startGoogleSignIn(returnPath, acceptedTerms);
    },
    onSuccess: (result) => {
      if (result) completeSignIn(result);
    },
  });
}
