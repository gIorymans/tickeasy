"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mockCreatePromotion,
  mockGetPromotion,
  mockGetPromotionScopeOptions,
  mockListPromotions,
  mockSetPromotionPaused,
  mockUpdatePromotion,
  type PromotionListQuery,
} from "@/mocks/admin-promotions.mock";
import type { PromotionDetailDto, PromotionInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** One page of platform vouchers (TASK 17.1). */
export function usePromotions(query: PromotionListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminPromotions(JSON.stringify(query)),
    queryFn: async ({ signal }) => (await mockListPromotions(query, signal)).data,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full voucher with its latest uses; `null` data means the id does not exist (TASK 17.3). */
export function usePromotion(id: string | null) {
  return useQuery<PromotionDetailDto | null>({
    queryKey: QUERY_KEYS.adminPromotion(id ?? ""),
    queryFn: async ({ signal }) => (id ? (await mockGetPromotion(id, signal)).data : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Categories and events a voucher can be limited to (TASK 17.2). */
export function usePromotionScopeOptions() {
  return useQuery({
    queryKey: QUERY_KEYS.adminPromotionScopeOptions,
    queryFn: async ({ signal }) => (await mockGetPromotionScopeOptions(signal)).data,
    retry: retryOnServerError,
  });
}

function useRefreshPromotion() {
  const queryClient = useQueryClient();
  return (data: PromotionDetailDto) => {
    queryClient.setQueryData(QUERY_KEYS.adminPromotion(data.id), data);
    void queryClient.invalidateQueries({ queryKey: ["admin", "promotions"] });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(data.id) });
  };
}

/** Creates a voucher, as a draft or published. */
export function useCreatePromotion() {
  const refresh = useRefreshPromotion();
  return useMutation({
    mutationFn: async ({ input, publish }: { input: PromotionInput; publish: boolean }) =>
      (await mockCreatePromotion(input, publish)).data,
    onSuccess: refresh,
  });
}

/** Saves an edit; a draft can be published in the same save. */
export function useUpdatePromotion() {
  const refresh = useRefreshPromotion();
  return useMutation({
    mutationFn: async ({ id, input, publish }: { id: string; input: PromotionInput; publish: boolean }) =>
      (await mockUpdatePromotion(id, input, publish)).data,
    onSuccess: refresh,
  });
}

/** Pauses or resumes a voucher (TASK 17.3). */
export function useSetPromotionPaused() {
  const refresh = useRefreshPromotion();
  return useMutation({
    mutationFn: async ({ id, paused }: { id: string; paused: boolean }) => (await mockSetPromotionPaused(id, paused)).data,
    onSuccess: refresh,
  });
}
