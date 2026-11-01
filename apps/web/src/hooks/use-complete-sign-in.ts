"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useRouter } from "@/i18n/navigation";
import { resolvePostLoginPath } from "@/lib/auth/return-url";
import type { SignInResult } from "@/types/account";
import { QUERY_KEYS } from "./query-keys";

/**
 * What happens once a session starts (password, activation code, Google): drop data cached as a
 * guest (or for a previous account), then open the page the visitor came from, or the default page
 * of the account: "Việc cần xử lý" for a platform admin, the home page otherwise. The locale is kept.
 * @param returnUrl raw `returnUrl` query value; unsafe values are ignored
 */
export function useCompleteSignIn(returnUrl: string | null) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useCallback(
    (result: SignInResult) => {
      queryClient.clear();
      queryClient.setQueryData(QUERY_KEYS.session, result.account);
      router.replace(resolvePostLoginPath(returnUrl, result.isPlatformAdmin));
      router.refresh();
    },
    [queryClient, router, returnUrl],
  );
}
