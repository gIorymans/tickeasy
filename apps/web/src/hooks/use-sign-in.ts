"use client";

import { useMutation } from "@tanstack/react-query";
import { signInWithPassword } from "@/services/session-service";
import { useCompleteSignIn } from "./use-complete-sign-in";

interface SignInInput {
  email: string;
  password: string;
}

/**
 * Signs in with email and password, then continues to `returnUrl` (see `useCompleteSignIn`).
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useSignIn(returnUrl: string | null) {
  const completeSignIn = useCompleteSignIn(returnUrl);

  return useMutation({
    mutationFn: ({ email, password }: SignInInput) => signInWithPassword(email, password),
    onSuccess: completeSignIn,
  });
}
