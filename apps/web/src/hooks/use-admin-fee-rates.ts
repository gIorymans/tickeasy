"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchDefaultFeeRate, fetchFeeRateOverview, saveFeeRates } from "@/services/admin-service";
import type { FeeRateChangesInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Platform, organization and event rates with their history (TASK 18). */
export function useFeeRates() {
  return useQuery({
    queryKey: QUERY_KEYS.adminFeeRates,
    queryFn: ({ signal }) => fetchFeeRateOverview(signal),
    retry: retryOnServerError,
  });
}

/** Saves every pending change at once; organizations and event reviews show the new rates too. */
export function useSaveFeeRates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: FeeRateChangesInput) => await saveFeeRates(changes),
    // Some changes may have been saved before another one was refused.
    onError: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminFeeRates }),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.adminFeeRates, data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "organization"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review"] });
    },
  });
}

/** Highest refund rate an organizer's policy may offer, in percent; null until it has been read. */
export function useRefundCapPercent(): number | null {
  const query = useQuery({
    queryKey: QUERY_KEYS.adminRefundCap,
    queryFn: async ({ signal }) => await fetchDefaultFeeRate(signal),
    retry: retryOnServerError,
  });
  const basisPoints = query.data?.buyerCancellationMaxRefundRateBp;
  return basisPoints === undefined || basisPoints === null ? null : basisPoints / 100;
}
