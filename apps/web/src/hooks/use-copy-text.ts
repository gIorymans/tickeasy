"use client";

import { useEffect, useRef, useState } from "react";

/** How long the "copied" confirmation (the tick icon) stays visible. */
const STATUS_VISIBLE_MS = 2_000;

export type CopyStatus = "idle" | "copied" | "failed";

/** Copies a short text (an order code) to the clipboard and reports the result for a while. */
export function useCopyText() {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async (text: string) => {
    let next: CopyStatus = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      console.warn("Copying to the clipboard failed", error);
      next = "failed";
    }
    setStatus(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), STATUS_VISIBLE_MS);
  };

  return { status, copy };
}
