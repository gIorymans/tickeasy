import { useFormatter, useTranslations } from "next-intl";
import { EVENT_TIME_ZONE, getZonedDateParts } from "@/lib/format/event-date";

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
  /** e.g. "20/10" or "20 Oct". */
  dayMonth: string;
  /** Month heading, e.g. "Tháng 10/2026" or "October 2026". */
  monthYear: string;
  /** `YYYY-MM` in the venue time zone, for grouping by month. */
  monthKey: string;
}

/**
 * Date, time and price formatters for event screens, usable in Server and Client Components.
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
      monthLong: tDate(`monthLong.${MONTH_KEYS[parts.month - 1] ?? "m1"}`),
      monthNumber: String(parts.month).padStart(2, "0"),
      monthNumeric: String(parts.month),
      day: String(parts.day).padStart(2, "0"),
      year: String(parts.year),
    };
    return {
      dateKey: parts.dateKey,
      day: String(parts.day),
      stubMeta: tEvents("dateStubMeta", values),
      longDate: tEvents("longDate", values),
      shortDate: tEvents("shortDate", values),
      dayMonth: tEvents("dayMonth", values),
      monthYear: tEvents("monthYear", values),
      monthKey: parts.dateKey.slice(0, 7),
    };
  };

  /** Clock time in the venue time zone, e.g. "19:30" or "7:30 PM". */
  const formatTime = (isoUtc: string): string =>
    format.dateTime(new Date(isoUtc), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: EVENT_TIME_ZONE,
    });

  /** e.g. "T7, 18/10/2026 · 19:30" or "Sat, 18 Oct 2026 · 7:30 PM". */
  const formatDateTime = (isoUtc: string): string =>
    tEvents("dateTime", { date: describeDate(isoUtc).longDate, time: formatTime(isoUtc) });

  const formatPrice = (amount: number): string =>
    format.number(amount, { style: "currency", currency: "VND", maximumFractionDigits: 0 });

  /** Whole percent, e.g. 70 → "70%". */
  const formatPercent = (percent: number): string =>
    format.number(percent / 100, { style: "percent", maximumFractionDigits: 0 });

  /** Rate in basis points, e.g. 7000 → "70%", 7050 → "70,5%". */
  const formatRateBp = (basisPoints: number): string =>
    format.number(basisPoints / 10_000, { style: "percent", maximumFractionDigits: 2 });

  return { describeDate, formatTime, formatDateTime, formatPrice, formatPercent, formatRateBp };
}
