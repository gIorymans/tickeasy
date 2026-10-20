"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import type { OtpFailure } from "@/lib/auth/otp-error";

/** Translates a refused code into what happened and what to do next. */
export function useOtpFailureMessage() {
  const t = useTranslations("Auth.otp.errors");
  return useCallback(
    (failure: OtpFailure | null): string | null => {
      if (!failure) return null;
      if (failure.kind === "invalid") {
        return failure.remainingAttempts === null
          ? t("invalid")
          : t("invalidWithAttempts", { count: failure.remainingAttempts });
      }
      return t(failure.kind);
    },
    [t],
  );
}
