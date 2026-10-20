"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Often enough that the displayed second changes on time even when a tick is late. */
const TICK_MS = 250;

function subscribeTicks(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, TICK_MS);
  return () => window.clearInterval(timer);
}

/**
 * Whole seconds left until a deadline, updated every second; null without a deadline. Components
 * re-render only when the value changes, and a throttled background tab shows the right value as
 * soon as it wakes up because the value is computed from the deadline, not decremented.
 * @param deadline epoch milliseconds on the browser clock, or null
 */
export function useSecondsLeft(deadline: number | null): number | null {
  const getSnapshot = useCallback(
    () => (deadline === null ? null : Math.max(0, Math.ceil((deadline - Date.now()) / 1_000))),
    [deadline],
  );
  return useSyncExternalStore(subscribeTicks, getSnapshot, () => null);
}

/**
 * True once a deadline has passed. Cheaper than `useSecondsLeft` for large screens that only
 * need to know when it is over: they re-render once, at the deadline.
 * @param deadline epoch milliseconds on the browser clock, or null (never past)
 */
export function useIsPast(deadline: number | null): boolean {
  const getSnapshot = useCallback(() => deadline !== null && Date.now() >= deadline, [deadline]);
  return useSyncExternalStore(subscribeTicks, getSnapshot, () => false);
}

/**
 * Deadline of a gateway timestamp on the browser clock.
 * @param isoUtc gateway instant, e.g. a hold's `expires_at`
 * @param clockOffsetMs gateway clock minus browser clock
 */
export function toLocalDeadline(isoUtc: string, clockOffsetMs: number): number {
  return Date.parse(isoUtc) - clockOffsetMs;
}
