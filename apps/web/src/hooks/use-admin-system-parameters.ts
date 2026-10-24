"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockGetSystemParameterOverview, mockSaveSystemParameters } from "@/mocks/admin-system-parameters.mock";
import type { SystemParameterChangesInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Values, last update per group and change log of the system parameters screen (TASK 19). */
export function useSystemParameterOverview() {
  return useQuery({
    queryKey: QUERY_KEYS.adminSystemParameterOverview,
    queryFn: async ({ signal }) => (await mockGetSystemParameterOverview(signal)).data,
    retry: retryOnServerError,
  });
}

/** Saves one group; the review queues read the new SLA right after. */
export function useSaveSystemParameters() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: SystemParameterChangesInput) => (await mockSaveSystemParameters(changes)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.adminSystemParameterOverview, data);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSystemParameters, exact: true });
    },
  });
}
