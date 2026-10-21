"use client";

import { useEffect } from "react";

/**
 * Keeps the screen on while `enabled` (Screen Wake Lock API), so the QR code stays visible in the
 * gate queue. The browser drops the lock when the tab is hidden, so it is asked again when the tab
 * comes back. Browsers without the API, or refusing it (e.g. battery saver), simply keep their
 * normal screen timeout.
 */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let isActive = true;

    const request = async () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (isActive) sentinel = next;
        else await next.release();
      } catch (error) {
        // Not an app failure: the screen only follows its usual timeout.
        console.warn("The screen wake lock was refused", error instanceof Error ? error.name : "unknown");
      }
    };

    void request();
    const onVisibilityChange = () => void request();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      isActive = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void sentinel?.release();
    };
  }, [enabled]);
}
