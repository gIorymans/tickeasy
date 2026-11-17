"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addFeaturedEvent,
  listFeaturedEvents,
  removeFeaturedEvent,
  reorderFeaturedEvents,
  searchFeaturableEvents,
} from "@/services/admin-catalog-content-service";
import type { FeaturedEventDto } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { useOptimisticReorder } from "./use-optimistic-reorder";
import { retryOnServerError } from "./use-org-membership";

const KEY = QUERY_KEYS.adminFeaturedEvents;

/** Pinned events in display order (TASK 16.1). */
export function useFeaturedEvents() {
  return useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => listFeaturedEvents(signal),
    retry: retryOnServerError,
  });
}

/** Published events matching `term` by name, for the add-event dialog (TASK 16.2). */
export function useFeaturableEventSearch(term: string) {
  const featured = useFeaturedEvents();
  const pinned = featured.data;
  return useQuery({
    queryKey: QUERY_KEYS.adminFeaturableEvents(term.trim()),
    queryFn: ({ signal }) => searchFeaturableEvents(term, signal),
    // The public search catches up with pins after a short delay; the admin list is current.
    select: (results: FeaturedEventDto[]) =>
      pinned ? results.map((event) => ({ ...event, is_featured: pinned.some((item) => item.id === event.id) })) : results,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Pins or unpins an event, then reloads the list and the open search. */
function usePinMutation(run: (id: string) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      // The search marks pinned events from the list, so it refreshes after the list.
      await queryClient.invalidateQueries({ queryKey: KEY });
      void queryClient.invalidateQueries({ queryKey: ["admin", "featurable-events"] });
    },
  });
}

export function useAddFeaturedEvent() {
  return usePinMutation(addFeaturedEvent);
}

export function useRemoveFeaturedEvent() {
  return usePinMutation(removeFeaturedEvent);
}

export function useReorderFeaturedEvents() {
  return useOptimisticReorder<FeaturedEventDto>(KEY, reorderFeaturedEvents);
}
