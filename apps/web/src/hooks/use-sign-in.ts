"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/i18n/navigation";
import { resolvePostLoginPath } from "@/lib/auth/return-url";
import { signInWithPassword } from "@/services/session-service";

interface SignInInput {
  email: string;
  password: string;
}

/**
 * Signs in with email and password, drops data cached as a guest (or for a previous account),
 * then opens the page the visitor came from, or the default page of the account: "Việc cần xử lý"
 * for a platform admin, the home page otherwise. The current locale is kept.
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useSignIn(returnUrl: string | null) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: ({ email, password }: SignInInput) => signInWithPassword(email, password),
    onSuccess: (result) => {
      queryClient.clear();
      router.replace(resolvePostLoginPath(returnUrl, result.isPlatformAdmin));
      router.refresh();
    },
  });
}
