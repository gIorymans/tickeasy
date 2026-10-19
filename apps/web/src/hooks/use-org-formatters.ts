import { useFormatter, useTranslations } from "next-intl";
import { useEventFormatters } from "./use-event-formatters";

/** U+2212, the minus sign used for deductions (ORGANIZATION_DESIGN.md, number rules). */
export const MINUS_SIGN = "−";

const BASIS_POINTS_PER_UNIT = 10_000;
const ONE_DECIMAL_BELOW = 0.1;

/**
 * Number formatters of the organization workspace, following the ledger rules of
 * ORGANIZATION_DESIGN.md Typography: full VND amounts, deductions with U+2212, rates with one
 * decimal under 10% and whole numbers from 10%, counts paired with their total.
 * Usable in Server and Client Components.
 */
export function useOrgFormatters() {
  const format = useFormatter();
  const t = useTranslations("OrgFormat");
  const eventFormatters = useEventFormatters();

  /** Full integer VND, never abbreviated: "1.250.000.000 ₫". */
  const formatMoney = (amount: number): string => eventFormatters.formatPrice(amount);

  /** A deduction shown with the minus sign and no colour: "−62.500.000 ₫"; zero has no sign. */
  const formatDeduction = (amount: number): string =>
    amount === 0
      ? eventFormatters.formatPrice(0)
      : `${MINUS_SIGN}${eventFormatters.formatPrice(Math.abs(amount))}`;

  /**
   * Rate from a fraction: 0.045 → "4,5%", 0.05 → "5%", 0.7 → "70%".
   * Up to one decimal below 10%, whole numbers from 10%.
   */
  const formatRate = (fraction: number): string =>
    format.number(fraction, {
      style: "percent",
      maximumFractionDigits: Math.abs(fraction) < ONE_DECIMAL_BELOW ? 1 : 0,
    });

  /** Rate stored in basis points (`fee_rate_bp`): 450 → "4,5%". */
  const formatRateBp = (basisPoints: number): string =>
    formatRate(basisPoints / BASIS_POINTS_PER_UNIT);

  const formatCount = (value: number): string => format.number(value, { maximumFractionDigits: 0 });

  /** "8.412 / 12.000 vé". @param unit already translated unit, e.g. "vé" */
  const formatQuantityOf = (value: number, total: number, unit: string): string =>
    t("quantityOf", { value: formatCount(value), total: formatCount(total), unit });

  /** Full date and time for tables and statements: "18/10/2026 19:30". */
  const formatTableDateTime = (isoUtc: string): string =>
    t("tableDateTime", {
      date: eventFormatters.describeDate(isoUtc).shortDate,
      time: eventFormatters.formatTime(isoUtc),
    });

  return {
    ...eventFormatters,
    formatMoney,
    formatDeduction,
    formatRate,
    formatRateBp,
    formatCount,
    formatQuantityOf,
    formatTableDateTime,
  };
}
