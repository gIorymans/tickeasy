"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useBookingStore } from "@/stores/booking-store";

function subscribe(onChange: () => void): () => void {
  return useBookingStore.persist.onFinishHydration(onChange);
}

function getSnapshot(): boolean {
  return useBookingStore.persist.hasHydrated();
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Reads the booking flow back from sessionStorage after mount and reports when it is ready.
 * Until then booking screens show their skeleton, so the server HTML and the first client render
 * agree and a reload never flashes an empty selection.
 */
export function useBookingStoreHydrated(): boolean {
  const isHydrated = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!useBookingStore.persist.hasHydrated()) void useBookingStore.persist.rehydrate();
  }, []);

  return isHydrated;
}
