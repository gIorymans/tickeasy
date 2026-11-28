"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ROUTES } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { clearDocumentPreviews } from "@/lib/organizer/document-previews";
import { clearOfflineWallet } from "@/lib/tickets/offline-wallet";
import { endCurrentSession } from "@/services/session-service";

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
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.clear();
      router.replace(redirectTo);
      router.refresh();
    },
  });
}
