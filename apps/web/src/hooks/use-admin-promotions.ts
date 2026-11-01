"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getPromotion,
  listPromotions,
  loadPromotionScopeOptions,
  savePromotion,
  setPromotionActive,
  type PromotionListQuery,
  type PromotionScopeOptions,
  type SavedPromotion,
} from "@/services/admin-promotions-service";
import type { PromotionDetailDto, PromotionDto, PromotionInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

const NO_SCOPE_OPTIONS: PromotionScopeOptions = { categories: [], events: [] };

/**
 * Category and event names the vouchers point at. Without them a voucher still shows, with its
 * target ids in place of the names.
 */
function useScopeOptionsLoader() {
  const queryClient = useQueryClient();
  return () =>
    queryClient
      .ensureQueryData({
        queryKey: QUERY_KEYS.adminPromotionScopeOptions,
        queryFn: ({ signal }) => loadPromotionScopeOptions(signal),
      })
      .catch(() => NO_SCOPE_OPTIONS);
}

/** One page of platform vouchers (TASK 17.1). */
export function usePromotions(query: PromotionListQuery) {
  const loadOptions = useScopeOptionsLoader();
  return useQuery({
    queryKey: QUERY_KEYS.adminPromotions(JSON.stringify(query)),
    queryFn: async ({ signal }) => listPromotions(query, await loadOptions(), signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full voucher with its latest uses; `null` data means the id does not exist (TASK 17.3). */
export function usePromotion(id: string | null) {
  const loadOptions = useScopeOptionsLoader();
  return useQuery<PromotionDetailDto | null>({
    queryKey: QUERY_KEYS.adminPromotion(id ?? ""),
    queryFn: async ({ signal }) => (id ? getPromotion(id, await loadOptions(), signal) : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Categories and events a voucher can be limited to (TASK 17.2). */
export function usePromotionScopeOptions() {
  return useQuery({
    queryKey: QUERY_KEYS.adminPromotionScopeOptions,
    queryFn: ({ signal }) => loadPromotionScopeOptions(signal),
    retry: retryOnServerError,
  });
}

/** Shows the saved fields at once, keeping the usage history until the detail is read again. */
function useRefreshPromotion() {
  const queryClient = useQueryClient();
  return (promotion: PromotionDto) => {
    queryClient.setQueryData<PromotionDetailDto | null>(QUERY_KEYS.adminPromotion(promotion.id), (current) => ({
      ...promotion,
      usages: current?.usages ?? [],
    }));
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminPromotion(promotion.id) });
    void queryClient.invalidateQueries({ queryKey: ["admin", "promotions"] });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(promotion.id) });
  };
}

/** Creates a voucher, as a draft or published. */
export function useCreatePromotion() {
  const refresh = useRefreshPromotion();
  const loadOptions = useScopeOptionsLoader();
  return useMutation({
    mutationFn: async ({ input, publish }: { input: PromotionInput; publish: boolean }) =>
      savePromotion(null, input, publish, await loadOptions()),
    onSuccess: (saved: SavedPromotion) => refresh(saved.promotion),
  });
}

/** Saves an edit; a draft can be published in the same save. */
export function useUpdatePromotion() {
  const refresh = useRefreshPromotion();
  const loadOptions = useScopeOptionsLoader();
  return useMutation({
    mutationFn: async ({ id, input, publish }: { id: string; input: PromotionInput; publish: boolean }) =>
      savePromotion(id, input, publish, await loadOptions()),
    onSuccess: (saved: SavedPromotion) => refresh(saved.promotion),
  });
}

/** Pauses an active voucher, resumes a paused one or publishes a draft (TASK 17.3). */
export function useSetPromotionActive() {
  const refresh = useRefreshPromotion();
  const loadOptions = useScopeOptionsLoader();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => setPromotionActive(id, active, await loadOptions()),
    onSuccess: refresh,
  });
}
