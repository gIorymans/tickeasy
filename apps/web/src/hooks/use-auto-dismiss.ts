"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Calls `onDismiss` after `durationMs`, paused while `paused` is true (pointer over or focus
 * inside the notice), so a reader never loses a message they are still looking at.
 */
export function useAutoDismiss(durationMs: number, onDismiss: () => void) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(durationMs);
  const dismiss = useRef(onDismiss);

  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => dismiss.current(), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt));
    };
  }, [paused]);

  return { paused, setPaused };
}
