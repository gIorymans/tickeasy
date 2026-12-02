"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";

const KNOWN_CODES = [
  "SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE",
  "SYSTEM_PARAMETER_KEY_INVALID",
  "CATALOG_FINANCE_CONFIG_UNAVAILABLE",
] as const;

/** Turns a refused system parameter save into a message for the admin, by service error code. */
export function useParameterSaveErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminSystemParameters.saveErrors");
  return (error) => {
    const code = isApiError(error) ? KNOWN_CODES.find((item) => item === error.code) : undefined;
    return code ? t(code) : t("generic");
  };
}
