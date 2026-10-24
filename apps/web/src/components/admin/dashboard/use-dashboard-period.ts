"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  isDashboardPeriod,
  previousRange,
  resolvePeriod,
  todayInVenue,
  validateCustomRange,
  type CustomRangeError,
  type DayRange,
} from "@/lib/admin/dashboard-period";
import type { DashboardPeriod } from "@/types/admin";

const DEFAULT_PERIOD: DashboardPeriod = "30d";

/**
 * Period of the dashboard, kept in the query string (`?period=custom&from=…&to=…`) so a view can
 * be shared or reloaded. The custom dates are a draft until "Áp dụng".
 */
export function useDashboardPeriod() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [today] = useState(() => todayInVenue());

  const periodParam = searchParams.get("period");
  const period: DashboardPeriod = isDashboardPeriod(periodParam) ? periodParam : DEFAULT_PERIOD;
  const urlCustom = { from: searchParams.get("from") ?? "", to: searchParams.get("to") ?? "" };
  const range = resolvePeriod(period, today, urlCustom);

  // Custom dates start from the shown period, so switching to "Tùy chọn" keeps the current view.
  const [draft, setDraft] = useState<DayRange>(() => range ?? { from: "", to: "" });
  const [draftError, setDraftError] = useState<CustomRangeError | null>(null);

  const navigate = (params: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    router.replace(`${pathname}?${query}`, { scroll: false });
  };

  return {
    today,
    period,
    range,
    previous: range ? previousRange(period, range) : null,
    draft,
    draftError,
    setDraft: (next: Partial<DayRange>) => {
      setDraft((current) => ({ ...current, ...next }));
      setDraftError(null);
    },
    choose: (next: DashboardPeriod) => {
      setDraftError(null);
      if (next === "custom") {
        const start = range ?? draft;
        setDraft(start);
        if (!validateCustomRange(start, today)) navigate({ period: "custom", ...start });
        return;
      }
      navigate({ period: next });
    },
    applyCustom: () => {
      const error = validateCustomRange(draft, today);
      setDraftError(error);
      if (!error) navigate({ period: "custom", ...draft });
    },
  };
}

export type DashboardPeriodState = ReturnType<typeof useDashboardPeriod>;
