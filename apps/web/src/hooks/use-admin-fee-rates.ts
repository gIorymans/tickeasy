"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockGetFeeRates, mockSaveFeeRates } from "@/mocks/admin-fee-rates.mock";
import type { FeeRateChangesInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Platform, organization and event rates with their history (TASK 18). */
export function useFeeRates() {
  return useQuery({
    queryKey: QUERY_KEYS.adminFeeRates,
    queryFn: async ({ signal }) => (await mockGetFeeRates(signal)).data,
    retry: retryOnServerError,
  });
}

/** Saves every pending change at once; organizations and event reviews show the new rates too. */
export function useSaveFeeRates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: FeeRateChangesInput) => (await mockSaveFeeRates(changes)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.adminFeeRates, data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "organization"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review"] });
    },
  });
}
