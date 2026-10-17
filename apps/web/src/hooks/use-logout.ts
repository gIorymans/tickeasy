"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ROUTES } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { endCurrentSession } from "@/services/session-service";

/** Signs the buyer out, drops every cached personal query and returns to the home page. */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: endCurrentSession,
    onSuccess: () => {
      queryClient.clear();
      router.replace(ROUTES.home);
      router.refresh();
    },
  });
}
