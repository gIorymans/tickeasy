"use client";

import { format } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { useLocale } from "next-intl";
import { parseDay } from "@/lib/admin/dashboard-period";

/** Formats yyyy-MM-dd days: "24/10/2026" in full, "24/10" on chart axes. */
export function useDayFormat() {
  const locale = useLocale();
  const options = { locale: locale === "en" ? enUS : vi };
  const run = (day: string, pattern: string) => {
    const date = parseDay(day);
    return date ? format(date, pattern, options) : day;
  };
  return {
    full: (day: string) => run(day, locale === "en" ? "dd MMM yyyy" : "dd/MM/yyyy"),
    short: (day: string) => run(day, locale === "en" ? "dd MMM" : "dd/MM"),
  };
}
