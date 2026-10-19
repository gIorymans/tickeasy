"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

/** setTimeout cannot wait longer than this (about 24.8 days). */
const MAX_TIMEOUT_MS = 2_147_483_647;

/** Small margin so the server clock has also passed the instant when the page re-renders. */
const REFRESH_MARGIN_MS = 1_000;

/**
 * Re-renders the current page on the server once `isoUtc` is reached, for content that
 * changes at a known instant (e.g. sales opening).
 * @param isoUtc UTC ISO 8601 instant, or null to do nothing
 */
export function useRefreshAt(isoUtc: string | null): void {
  const router = useRouter();

  useEffect(() => {
    if (!isoUtc) return;
    const delay = Date.parse(isoUtc) - Date.now() + REFRESH_MARGIN_MS;
    if (delay <= 0 || delay > MAX_TIMEOUT_MS) return;
    const timer = setTimeout(() => router.refresh(), delay);
    return () => clearTimeout(timer);
  }, [isoUtc, router]);
}
