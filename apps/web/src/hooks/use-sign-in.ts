"use client";

import { useMutation } from "@tanstack/react-query";
import { signInWithPassword } from "@/services/session-service";
import { useCompleteSignIn } from "./use-complete-sign-in";

interface SignInInput {
  email: string;
  password: string;
  /** Only sent once the gateway asked for a CAPTCHA. */
  captchaToken: string | null;
}

/**
 * Signs in with email and password, then continues to `returnUrl` (see `useCompleteSignIn`).
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useSignIn(returnUrl: string | null) {
  const completeSignIn = useCompleteSignIn(returnUrl);

  return useMutation({
    mutationFn: ({ email, password, captchaToken }: SignInInput) =>
      signInWithPassword(email, password, captchaToken),
    onSuccess: completeSignIn,
  });
}
