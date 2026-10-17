import { useFormatter, useTranslations } from "next-intl";
import { getZonedDateParts } from "@/lib/format/event-date";

const MONTH_KEYS = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m10", "m11", "m12"] as const;

export interface EventDateLabels {
  /** `YYYY-MM-DD` in the venue time zone, for grouping. */
  dateKey: string;
  /** Day of month for the date stub, e.g. "18". */
  day: string;
  /** Second line of the date stub, e.g. "Th10 · T7" or "Oct · Sat". */
  stubMeta: string;
  /** e.g. "T7, 18/10/2026" or "Sat, 18 Oct 2026". */
  longDate: string;
  /** e.g. "18/10/2026" or "18 Oct 2026". */
  shortDate: string;
}

/**
 * Date and price formatters for event lists, usable in Server and Client Components.
 * Dates are shown in `Asia/Ho_Chi_Minh`; prices are integer VND.
 */
export function useEventFormatters() {
  const tEvents = useTranslations("Events");
  const tDate = useTranslations("DateTime");
  const format = useFormatter();

  const describeDate = (isoUtc: string): EventDateLabels => {
    const parts = getZonedDateParts(isoUtc);
    const values = {
      weekday: tDate(`weekdayShort.${parts.weekday}`),
      month: tDate(`monthShort.${MONTH_KEYS[parts.month - 1] ?? "m1"}`),
      monthNumber: String(parts.month).padStart(2, "0"),
      day: String(parts.day).padStart(2, "0"),
      year: String(parts.year),
    };
    return {
      dateKey: parts.dateKey,
      day: String(parts.day),
      stubMeta: tEvents("dateStubMeta", values),
      longDate: tEvents("longDate", values),
      shortDate: tEvents("shortDate", values),
    };
  };

  const formatPrice = (amount: number): string =>
    format.number(amount, { style: "currency", currency: "VND", maximumFractionDigits: 0 });

  return { describeDate, formatPrice };
}
