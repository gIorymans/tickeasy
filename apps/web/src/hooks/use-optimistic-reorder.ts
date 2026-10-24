"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * Saves a new order of an ordered admin list. The cached list is reordered at once and goes back
 * to the saved order if saving fails, so Up / Down feel instant.
 * @param queryKey cache entry holding the list in display order
 * @param save persists every id in the new order
 * @param onSettled runs after success or failure, e.g. to refresh related queries
 */
export function useOptimisticReorder<Item extends { id: string }>(
  queryKey: QueryKey,
  save: (orderedIds: string[]) => Promise<unknown>,
  onSettled?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onMutate: async (orderedIds: string[]) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Item[]>(queryKey);
      if (previous) {
        const byId = new Map(previous.map((item) => [item.id, item]));
        queryClient.setQueryData<Item[]>(
          queryKey,
          orderedIds.flatMap((id) => {
            const item = byId.get(id);
            return item ? [item] : [];
          }),
        );
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
      onSettled?.();
    },
  });
}
