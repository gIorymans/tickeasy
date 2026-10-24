import { TZDate } from "@date-fns/tz";
import { format as formatDate } from "date-fns";
import { useFormatter, useLocale } from "next-intl";
import { EVENT_TIME_ZONE } from "@/lib/format/event-date";

/** U+2212, the minus sign of deductions and negative amounts (ADMIN_DESIGN.md Components). */
export const ADMIN_MINUS_SIGN = "−";

const DATE_TIME_PATTERN = { vi: "dd/MM/yyyy HH:mm", en: "dd MMM yyyy HH:mm" } as const;

/**
 * Formatters of the admin area: full VND amounts with a real minus sign, counts, percentages and
 * table dates with the year in Asia/Ho_Chi_Minh ("17/10/2026 14:05").
 * Usable in Server and Client Components.
 */
export function useAdminFormatters() {
  const format = useFormatter();
  const locale = useLocale();
  const pattern = locale === "en" ? DATE_TIME_PATTERN.en : DATE_TIME_PATTERN.vi;

  const formatCount = (value: number): string => format.number(value, { maximumFractionDigits: 0 });

  /** "465.000.000 ₫" or "−465.000 ₫"; never abbreviated. */
  const formatMoney = (amount: number): string => {
    const text = format.number(Math.abs(amount), {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    });
    return amount < 0 ? `${ADMIN_MINUS_SIGN}${text}` : text;
  };

  /**
   * Large amounts shortened the Vietnamese way for dashboard figures: "12,4 tỷ ₫", "850 triệu ₫"
   * ("₫12.4B" in English). Amounts under a million stay in full. Show `formatMoney` on hover.
   */
  const formatMoneyShort = (amount: number): string => {
    const size = Math.abs(amount);
    if (size < 1_000_000) return formatMoney(amount);
    const sign = amount < 0 ? ADMIN_MINUS_SIGN : "";
    if (locale === "en") return `${sign}₫${format.number(size, { notation: "compact", maximumFractionDigits: 1 })}`;
    const [divisor, unit] = size >= 1_000_000_000 ? [1_000_000_000, "tỷ"] : [1_000_000, "triệu"];
    return `${sign}${format.number(size / divisor, { maximumFractionDigits: 1 })} ${unit} ₫`;
  };

  /** Signed change with one decimal when needed: "+30%", "−4,5%". */
  const formatPercentChange = (fraction: number): string => {
    const text = format.number(Math.abs(fraction), { style: "percent", maximumFractionDigits: 1 });
    if (fraction === 0) return text;
    return `${fraction > 0 ? "+" : ADMIN_MINUS_SIGN}${text}`;
  };

  /** Fee rate from basis points: 450 → "4,5%". */
  const formatFeeRate = (basisPoints: number): string =>
    format.number(basisPoints / 10_000, { style: "percent", maximumFractionDigits: 2 });

  /** Table date and time with the year, in the venue time zone. @param isoUtc UTC ISO 8601 */
  const formatDateTime = (isoUtc: string): string =>
    formatDate(new TZDate(isoUtc, EVENT_TIME_ZONE), pattern);

  return { formatCount, formatMoney, formatMoneyShort, formatPercentChange, formatFeeRate, formatDateTime };
}
