"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { matchesPathPrefix, ROUTES } from "@/config/routes";
import { usePathname, useRouter } from "@/i18n/navigation";
import { buildLoginPath } from "@/lib/auth/return-url";
import { clearDocumentPreviews } from "@/lib/organizer/document-previews";
import { clearOfflineWallet } from "@/lib/tickets/offline-wallet";
import type { SessionEndReason } from "@/lib/auth/session-end-reason";
import { forgetEndedSession } from "@/services/session-service";
import { QUERY_KEYS } from "./query-keys";

/**
 * Returns a handler that sends the buyer to sign-in with the reason their session
 * ended (expired, password changed, account locked) and the page to come back to. The offline
 * ticket wallet is removed, as on sign-out.
 */
export function useSessionEndHandler(): (reason: SessionEndReason) => void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  return useCallback(
    (reason: SessionEndReason) => {
      forgetEndedSession();
      // The ended session's tickets and QR keys must not stay on the device (dynamic-qr-flow.md 2.3).
      void clearOfflineWallet();
      void clearDocumentPreviews();
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== QUERY_KEYS.session[0],
      });
      queryClient.setQueryData(QUERY_KEYS.session, null);
      if (matchesPathPrefix(pathname, ROUTES.login)) return;
      const returnUrl = `${pathname}${window.location.search}`;
      router.replace(buildLoginPath(returnUrl, reason));
    },
    [pathname, queryClient, router],
  );
}
