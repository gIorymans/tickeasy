"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isMockApiDomain } from "@/config/api";
import { mockGetFeeRates, mockSaveFeeRates } from "@/mocks/admin-fee-rates.mock";
import { fetchFeeRateOverview, saveFeeRates } from "@/services/admin-fee-rates-service";
import type { FeeRateChangesInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Fee rates come from Catalog unless the `admin-fee-rates` domain is mocked. */
const isMocked = () => isMockApiDomain("admin-fee-rates");

/** Platform, organization and event rates with their history (TASK 18). */
export function useFeeRates() {
  return useQuery({
    queryKey: QUERY_KEYS.adminFeeRates,
    queryFn: async ({ signal }) => (isMocked() ? (await mockGetFeeRates(signal)).data : fetchFeeRateOverview(signal)),
    retry: retryOnServerError,
  });
}

/** Saves every pending change at once; organizations and event reviews show the new rates too. */
export function useSaveFeeRates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: FeeRateChangesInput) => (isMocked() ? (await mockSaveFeeRates(changes)).data : saveFeeRates(changes)),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.adminFeeRates, data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "organization"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review"] });
    },
  });
}
