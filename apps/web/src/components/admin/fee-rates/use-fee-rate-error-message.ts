"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";

const KNOWN_CODES = [
  "CATALOG_FEE_RATE_OUT_OF_RANGE",
  "CATALOG_MODERATION_REASON_REQUIRED",
  "CATALOG_INVALID_EFFECTIVE_DATE_RANGE",
  "CATALOG_FEE_OVERRIDE_ID_INVALID",
  "CATALOG_FEE_OVERRIDE_NOT_FOUND",
  "CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE",
  "CATALOG_EVENT_FEE_ALREADY_LOCKED",
  "CATALOG_EVENT_NOT_FOUND",
  "CATALOG_FINANCE_CONFIG_UNAVAILABLE",
] as const;

/** Turns a refused fee rate save into a message for the admin, by Catalog error code. */
export function useFeeRateErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminFeeRates.saveErrors");
  return (error) => {
    const code = isApiError(error) ? KNOWN_CODES.find((item) => item === error.code) : undefined;
    return code ? t(code) : t("generic");
  };
}
