"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mockCreateCategory,
  mockListCategories,
  mockReorderCategories,
  mockSetCategoryActive,
  mockUpdateCategory,
} from "@/mocks/admin-categories.mock";
import type { AdminCategoryDto, AdminCategoryInput } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

const KEY = QUERY_KEYS.adminCategories;

/** Every category in display order (TASK 15.1). */
export function useCategories() {
  return useQuery({
    queryKey: KEY,
    queryFn: async ({ signal }) => (await mockListCategories(signal)).data,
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
    mutationFn: async (input: AdminCategoryInput) => (await mockCreateCategory(input)).data,
    onSuccess: (data) => invalidate(data.id),
  });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: AdminCategoryInput }) =>
      (await mockUpdateCategory(id, input)).data,
    onSuccess: (_data, { id }) => invalidate(id),
  });
}

export function useSetCategoryActive() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      (await mockSetCategoryActive(id, isActive)).data,
    onSuccess: (_data, { id }) => invalidate(id),
  });
}

/**
 * Saves a new order. The list updates at once and goes back to the saved order if saving fails,
 * so Up / Down feel instant.
 */
export function useReorderCategories() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: async (orderedIds: string[]) => (await mockReorderCategories(orderedIds)).data,
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: KEY });
      const previous = queryClient.getQueryData<AdminCategoryDto[]>(KEY);
      if (previous) {
        const byId = new Map(previous.map((item) => [item.id, item]));
        queryClient.setQueryData<AdminCategoryDto[]>(
          KEY,
          orderedIds.flatMap((id, index) => {
            const item = byId.get(id);
            return item ? [{ ...item, display_order: index + 1 }] : [];
          }),
        );
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(KEY, context.previous);
    },
    onSettled: () => invalidate(),
  });
}
