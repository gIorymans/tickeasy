/** What the buyer confirmed on step 3; one idempotency key per distinct request. */
export interface PaymentRequestContent {
  methodCode: string;
  /** Total shown on screen, VND integer. */
  payableAmount: number;
  voucherCode: string | null;
}

/**
 * Stable text of a step 3 request, compared to decide whether a stored idempotency key still
 * belongs to it (the hold is compared separately).
 */
export function paymentFingerprint(content: PaymentRequestContent): string {
  return JSON.stringify([content.methodCode, content.payableAmount, content.voucherCode]);
}
