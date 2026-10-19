"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import { useSessionEndHandler } from "./use-session-end-handler";

/**
 * Watches every query and mutation: when the gateway reports that the session
 * expired, was revoked or the account was locked, the buyer is sent to sign-in.
 */
export function useSessionEndWatcher(): void {
  const queryClient = useQueryClient();
  const handleSessionEnd = useSessionEndHandler();

  useEffect(() => {
    const onError = (error: unknown) => {
      const reason = getSessionEndReason(error);
      if (reason) handleSessionEnd(reason);
    };

    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") {
        onError(event.action.error);
      }
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") {
        onError(event.action.error);
      }
    });

    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [handleSessionEnd, queryClient]);
}
