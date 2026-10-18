"use client";

import { useEffect, useRef, useState } from "react";

/** How long the "copied" confirmation stays visible. */
const STATUS_VISIBLE_MS = 4_000;

export type ShareStatus = "idle" | "copied" | "failed";

/**
 * Shares the current page without its query string (so a picked session is not forced on
 * others): the system share sheet when the browser has one, otherwise the clipboard.
 * @param title shared title, e.g. the event name
 */
export function useShareLink(title: string) {
  const [status, setStatus] = useState<ShareStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const showStatus = (next: ShareStatus) => {
    setStatus(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), STATUS_VISIBLE_MS);
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Closing the share sheet is not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.warn("Web Share failed, falling back to the clipboard", error);
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showStatus("copied");
    } catch (error) {
      console.warn("Copying the event link failed", error);
      showStatus("failed");
    }
  };

  return { status, share };
}
