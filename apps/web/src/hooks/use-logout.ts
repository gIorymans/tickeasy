"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ROUTES } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { endCurrentSession } from "@/services/session-service";

/**
 * Signs the account out, drops every cached personal query and leaves the area.
 * @param redirectTo locale-free page opened afterwards; the home page for buyers and organizers
 */
export function useLogout(redirectTo: string = ROUTES.home) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: endCurrentSession,
    onSuccess: () => {
      queryClient.clear();
      router.replace(redirectTo);
      router.refresh();
    },
  });
}
