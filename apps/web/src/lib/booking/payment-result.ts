import type { OrderDto, PaymentResult } from "@/types/payment";

/**
 * Reads what the gateway says about an order into the result the page shows. Only a final order
 * status counts: while the order still waits for payment, the page keeps confirming, even if the
 * transaction already reads failed or expired, because the gateway may still be asking MoMo during
 * its 2 to 3 minute grace period (booking-reservation-business 3.1).
 * - `PAID`: the tickets were issued.
 * - `CANCELLED` or `REFUNDED` with a successful transaction: MoMo confirmed after the hold ended and
 *   the tickets were gone, so the order is refunded in full (pricing-fee-business 7).
 * - `CANCELLED` otherwise: the payment failed or was cancelled on MoMo.
 * @param clockOffsetMs gateway clock minus browser clock, for the countdown of a hold still kept
 */
export function toPaymentResult(dto: OrderDto, clockOffsetMs: number): PaymentResult {
  switch (dto.status) {
    case "PAID":
      return { kind: "paid" };
    case "CANCELLED":
    case "REFUNDED": {
      if (dto.payment?.status === "SUCCESS") {
        return {
          kind: "lateRefund",
          refundAmount: dto.refund?.refund_amount ?? dto.pricing.payable_amount,
          isRefunded: dto.refund?.status === "SUCCESS",
        };
      }
      const hold = dto.reservation && {
        id: dto.reservation.id,
        sessionId: dto.session.id,
        eventId: dto.event.id,
        expiresAt: dto.reservation.expires_at,
        clockOffsetMs,
      };
      return {
        kind: "failed",
        reason: dto.payment?.status === "CANCELLED" ? "cancelled" : "failed",
        hold,
      };
    }
    default:
      return { kind: "pending" };
  }
}

/** True once the gateway gave its final answer; the page stops asking. */
export function isFinalPaymentResult(result: PaymentResult): boolean {
  return result.kind !== "pending";
}
