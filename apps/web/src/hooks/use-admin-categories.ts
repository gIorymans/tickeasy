"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAdminCategory,
  listAdminCategories,
  reorderAdminCategories,
  setAdminCategoryActive,
  updateAdminCategory,
} from "@/services/admin-catalog-content-service";
import type { AdminCategoryDto, AdminCategoryInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { useOptimisticReorder } from "./use-optimistic-reorder";
import { retryOnServerError } from "./use-org-membership";

const KEY = QUERY_KEYS.adminCategories;

/** Every category in display order (TASK 15.1). */
export function useCategories() {
  return useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => listAdminCategories(signal),
    retry: retryOnServerError,
  });
}

function useInvalidateCategories() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    void queryClient.invalidateQueries({ queryKey: KEY });
    if (id) void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
  };
}

export function useCreateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (input: AdminCategoryInput) => createAdminCategory(input),
    onSuccess: (data) => invalidate(data.id),
  });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AdminCategoryInput }) => updateAdminCategory(id, input),
    onSuccess: (_data, { id }) => invalidate(id),
  });
}

export function useSetCategoryActive() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setAdminCategoryActive(id, isActive),
    onSuccess: (_data, { id }) => invalidate(id),
  });
}

/** Saves a new order; the list moves at once and rolls back if saving fails. */
export function useReorderCategories() {
  return useOptimisticReorder<AdminCategoryDto>(KEY, reorderAdminCategories);
}
