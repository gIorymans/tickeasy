"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether `query` currently matches, kept in sync as the viewport changes.
 * The server render and the first client render assume no match.
 * @param query CSS media query, e.g. "(max-width: 767px)"
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
