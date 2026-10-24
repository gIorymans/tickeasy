"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mockAddFeaturedEvent,
  mockListFeaturedEvents,
  mockRemoveFeaturedEvent,
  mockReorderFeaturedEvents,
  mockSearchFeaturableEvents,
} from "@/mocks/admin-featured-events.mock";
import type { FeaturedEventDto } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { useOptimisticReorder } from "./use-optimistic-reorder";
import { retryOnServerError } from "./use-org-membership";

const KEY = QUERY_KEYS.adminFeaturedEvents;

/** Pinned events in display order (TASK 16.1). */
export function useFeaturedEvents() {
  return useQuery({
    queryKey: KEY,
    queryFn: async ({ signal }) => (await mockListFeaturedEvents(signal)).data,
    retry: retryOnServerError,
  });
}

/** Approved events matching `term` by name or code, for the add-event dialog (TASK 16.2). */
export function useFeaturableEventSearch(term: string) {
  return useQuery({
    queryKey: QUERY_KEYS.adminFeaturableEvents(term.trim()),
    queryFn: async ({ signal }) => (await mockSearchFeaturableEvents(term, signal)).data,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Pins or unpins an event and refreshes the list and the open search. */
function usePinMutation(run: (id: string) => Promise<{ data: FeaturedEventDto[] }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await run(id)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(KEY, data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "featurable-events"] });
    },
  });
}

export function useAddFeaturedEvent() {
  return usePinMutation(mockAddFeaturedEvent);
}

export function useRemoveFeaturedEvent() {
  return usePinMutation(mockRemoveFeaturedEvent);
}

export function useReorderFeaturedEvents() {
  return useOptimisticReorder<FeaturedEventDto>(KEY, async (orderedIds) => (await mockReorderFeaturedEvents(orderedIds)).data);
}
