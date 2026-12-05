"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";

const STATUS_REASONS: Record<number, "invalid" | "sessionEnded" | "forbidden" | "notFound" | "conflict"> = {
  400: "invalid",
  401: "sessionEnded",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  422: "invalid",
};

/**
 * Says why an admin request failed: by its error code, else by its HTTP status. Only a request that
 * never got a response blames the network, and the backend's own English text is never shown.
 * @returns a function taking the error and, optionally, a sentence naming what failed, put first
 */
export function useAdminErrorMessage(): (error: unknown, summary?: string) => string {
  const t = useTranslations("AdminErrors");
  return useCallback(
    (error: unknown, summary?: string) => {
      const reason = () => {
        if (!isApiError(error)) return t("unknown");
        const key = `codes.${error.code}` as Parameters<typeof t>[0];
        if (t.has(key)) return t(key);
        if (error.code === API_ERROR_CODES.network) return t("network");
        if (error.status >= 500) return t("server");
        const byStatus = STATUS_REASONS[error.status];
        return byStatus ? t(byStatus) : t("unexpected", { code: error.code });
      };
      return summary ? `${summary} ${reason()}` : reason();
    },
    [t],
  );
}
