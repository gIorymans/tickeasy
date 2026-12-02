"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSystemParameterOverview, saveSystemParameterGroup } from "@/services/admin-system-parameter-service";
import { fetchCatalogSystemParameters, updateCatalogSystemParameters } from "@/services/admin-review-service";
import type { SystemParameterChangesInput, UpdateCatalogSystemParametersRequestDto } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Values, last update per group and change log of the system parameters screen (b0–b3). */
export function useSystemParameterOverview() {
  return useQuery({
    queryKey: QUERY_KEYS.adminSystemParameterOverview,
    queryFn: async ({ signal }) => fetchSystemParameterOverview(signal),
    retry: retryOnServerError,
  });
}

/** Saves one group; the review queues and settlement screens read the new values right after. */
export function useSaveSystemParameters() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: SystemParameterChangesInput) => {
      await saveSystemParameterGroup(changes);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSystemParameterOverview });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSystemParameters, exact: true });
    },
  });
}

/**
 * Catalog Sprint 2 (API 30):
 * Queries platform operational parameters (reservation TTL, waiting room threshold, check-in window).
 */
export function useCatalogSystemParameters() {
  return useQuery({
    queryKey: QUERY_KEYS.adminCatalogSystemParameters,
    queryFn: async ({ signal }) => (await fetchCatalogSystemParameters(signal)).data,
    retry: retryOnServerError,
  });
}

/**
 * Catalog Sprint 2 (API 30):
 * Updates platform operational parameters.
 */
export function useUpdateCatalogSystemParameters() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: UpdateCatalogSystemParametersRequestDto) =>
      (await updateCatalogSystemParameters(request)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.adminCatalogSystemParameters, data);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminCatalogSystemParameters, exact: true });
    },
  });
}
