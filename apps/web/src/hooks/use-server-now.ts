"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Ticket tags change at known instants (QR opening, session end); a coarse clock is enough. */
const TICK_MS = 30_000;

function subscribeTicks(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, TICK_MS);
  return () => window.clearInterval(timer);
}

/**
 * Gateway time on the browser, refreshed every 30 seconds (rounded down so renders in between see
 * the same value); null during server rendering.
 * @param clockOffsetMs gateway clock minus browser clock
 */
export function useServerNow(clockOffsetMs: number): number | null {
  const getSnapshot = useCallback(
    () => Math.floor((Date.now() + clockOffsetMs) / TICK_MS) * TICK_MS,
    [clockOffsetMs],
  );
  return useSyncExternalStore(subscribeTicks, getSnapshot, () => null);
}
