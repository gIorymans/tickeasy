/**
 * Valid platform fee rates, in basis points (1% = 100). The buyer refund cap of 80% (pricing rule
 * 5) leaves a 20% penalty that must cover the platform fee and the gateway fees, so the platform
 * fee stays well below it.
 */
export const FEE_RATE_MIN_BP = 0;
export const FEE_RATE_MAX_BP = 1_500;

export type FeeRateFieldError = "rateRequired" | "rateInvalid" | "rateOutOfRange" | "noteRequired";

/**
 * Basis points from what the admin typed as a percent: "4,5" or "4.5" → 450. Null for empty
 * input, NaN for anything that is not a number with at most two decimals.
 */
export function parseFeeRatePercent(text: string): number | null {
  const value = text.trim().replace(",", ".");
  if (!value) return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return Number.NaN;
  return Math.round(Number(value) * 100);
}

/** Percent text for an input from basis points: 450 → "4,5" (vi) or "4.5" (en). */
export function formatFeeRateInput(basisPoints: number, locale: string): string {
  const text = String(basisPoints / 100);
  return locale === "vi" ? text.replace(".", ",") : text;
}

export function validateFeeRate(rateBp: number | null): FeeRateFieldError | null {
  if (rateBp === null) return "rateRequired";
  if (Number.isNaN(rateBp)) return "rateInvalid";
  if (rateBp < FEE_RATE_MIN_BP || rateBp > FEE_RATE_MAX_BP) return "rateOutOfRange";
  return null;
}

/** Rejection of a save by the server; `field` names the row, e.g. `org:org-001`. */
export class FeeRateValidationError extends Error {
  constructor(readonly errors: Record<string, FeeRateFieldError>) {
    super("Fee rate validation failed");
    this.name = "FeeRateValidationError";
  }
}

/** One change of a fee rate save was refused; `targetId` names the organization or event it was for. */
export class FeeRateSaveError extends Error {
  constructor(
    readonly targetId: string,
    readonly reason: unknown,
  ) {
    super("Fee rate change refused");
    this.name = "FeeRateSaveError";
  }
}
