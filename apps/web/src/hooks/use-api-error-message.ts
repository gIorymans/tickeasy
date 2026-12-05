"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { isApiError } from "@/lib/api/api-error";

/**
 * Explains a refused request by its gateway error code (`ApiErrors` messages), never showing the
 * gateway's own message.
 * @returns a function giving the message, or null for a code without one (network, unknown), so
 *   the caller keeps the fallback of its screen
 */
export function useApiErrorMessage() {
  const t = useTranslations("ApiErrors");
  return useCallback(
    (error: unknown): string | null => {
      if (!isApiError(error)) return null;
      const key = error.code as Parameters<typeof t>[0];
      return t.has(key) ? t(key) : null;
    },
    [t],
  );
}
