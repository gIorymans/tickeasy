"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ROUTES } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { clearDocumentPreviews } from "@/lib/organizer/document-previews";
import { clearOfflineWallet } from "@/lib/tickets/offline-wallet";
import { endCurrentSession } from "@/services/session-service";
import { QUERY_KEYS } from "./query-keys";

async function signOut(): Promise<void> {
  await endCurrentSession();
  // Tickets and QR keys saved for offline use must not outlive the session (dynamic-qr-flow.md 2.3).
  await Promise.all([clearOfflineWallet(), clearDocumentPreviews()]);
}

/**
 * Signs the account out, drops every cached personal query and the offline ticket wallet, and
 * leaves the area.
 * @param redirectTo locale-free page opened afterwards; the home page for buyers and organizers
 */
export function useLogout(redirectTo: string = ROUTES.home) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: async () => {
      await queryClient.cancelQueries();
      await signOut();
    },
    onSuccess: () => {
      // Avoid `queryClient.clear()` while protected shells (e.g. AdminShell) are still unmounting,
      // which would trigger a 401 refetch and redirect to `/login?reason=expired` after a clean logout.
      queryClient.setQueryData(QUERY_KEYS.session, null);
      queryClient.removeQueries({
        type: "inactive",
        predicate: (query) => query.queryKey[0] !== QUERY_KEYS.session[0],
      });
      router.replace(redirectTo);
      router.refresh();
    },
  });
}
