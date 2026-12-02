"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import type { SystemParameterField } from "@/lib/admin/system-parameters";

/**
 * Shows a stored value in its unit: "2 ngày làm việc", "14 ngày", "900 giây", "120 phút",
 * "D+15", "80%", "2,2%", "1.000 ₫", "10 vé", "5.000 người".
 */
export function useParameterFormat() {
  const t = useTranslations("AdminSystemParameters.values");
  const format = useFormatter();
  const { formatFeeRate, formatMoney } = useAdminFormatters();

  return (field: Pick<SystemParameterField, "unit" | "afterD">, value: number): string => {
    if (field.afterD) return t("afterD", { count: value });
    switch (field.unit) {
      case "businessDays":
        return t("businessDays", { count: value });
      case "days":
        return t("days", { count: value });
      case "seconds":
        return t("seconds", { count: value });
      case "minutes":
        return t("minutes", { count: value });
      case "tickets":
        return t("tickets", { count: value });
      case "people":
        return t("people", { count: value });
      case "percent":
        return format.number(value / 100, { style: "percent", maximumFractionDigits: 0 });
      case "basisPoints":
        return formatFeeRate(value);
      case "money":
        return formatMoney(value);
    }
  };
}
