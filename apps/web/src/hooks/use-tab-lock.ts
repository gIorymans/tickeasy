"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * - `pending`: still asking the browser
 * - `held`: this tab owns the lock
 * - `heldElsewhere`: another tab of the same browser owns it (or took it from this tab)
 */
export type TabLockState = "pending" | "held" | "heldElsewhere";

export interface TabLock {
  state: TabLockState;
  /** Takes the lock from the other tab, which then reports `heldElsewhere`. */
  takeOver: () => void;
}

/**
 * Keeps one tab of the browser in charge of a resource, using the Web Locks API. The lock is
 * held until the tab closes or the component unmounts. Browsers without Web Locks treat every
 * tab as the owner.
 * @param name lock name shared by the tabs that compete, e.g. one per waiting room session
 */
export function useTabLock(name: string): TabLock {
  const [state, setState] = useState<TabLockState>("pending");
  // Resolving this promise releases the lock held by this tab.
  const releaseRef = useRef<(() => void) | null>(null);
  // Bumped on unmount so a grant that arrives late is released instead of kept.
  const generationRef = useRef(0);

  const request = useCallback(
    (steal: boolean) => {
      const generation = generationRef.current;
      const isCurrent = () => generation === generationRef.current;

      if (!("locks" in navigator)) {
        setState("held");
        return;
      }
      const options: LockOptions = steal ? { steal: true } : { ifAvailable: true };
      navigator.locks
        .request(name, options, (lock) => {
          if (!isCurrent()) return undefined;
          if (!lock) {
            setState("heldElsewhere");
            return undefined;
          }
          setState("held");
          return new Promise<void>((resolve) => {
            releaseRef.current = resolve;
          });
        })
        .catch((error: unknown) => {
          // Another tab stole the lock: the browser rejects this tab's request with AbortError.
          if (error instanceof DOMException && error.name === "AbortError") {
            releaseRef.current = null;
            if (isCurrent()) setState("heldElsewhere");
            return;
          }
          throw error;
        });
    },
    [name],
  );

  useEffect(() => {
    // Deferred so a mount that is immediately undone (React Strict Mode) never asks for the lock;
    // otherwise the discarded request would hold it and this tab would see itself as another tab.
    const timer = window.setTimeout(() => request(false), 0);
    return () => {
      window.clearTimeout(timer);
      generationRef.current += 1;
      releaseRef.current?.();
      releaseRef.current = null;
    };
  }, [request]);

  const takeOver = useCallback(() => request(true), [request]);

  return { state, takeOver };
}
