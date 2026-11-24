import type { Reservation } from "./booking";
import type { LocalizedTextDto } from "./catalog";
import type { CheckoutItemDto, CheckoutLine, CheckoutPricing, CheckoutPricingDto } from "./checkout";

// Assumed gateway payloads of booking step 3 (FR25). docs/03-architecture has no reservation or
// payment flow yet (ticket-reservation-flow.md is empty), so the contract is inferred from
// payment-service (`payment_methods`, `payment_transactions`) and booking-service (`orders`).

/** Values of payment-service `payment_methods.provider`. */
export type PaymentProvider = "MOMO" | "VNPAY" | "ZALOPAY" | "FAKE_PROVIDER";

/** `GET /api/v1/payment-methods` (payment 01): one row of `payment_methods`, camelCase. */
export interface PaymentMethodDto {
  code: string;
  provider: PaymentProvider;
  /** Brand name as configured, e.g. "MoMo"; not translated. */
  displayName: string;
  iconUrl: string | null;
  displayOrder: number;
  /** Disabled methods are never offered to the buyer. */
  isActive: boolean;
}

/**
 * Assumed body of `POST /api/v1/orders`, sent with an `Idempotency-Key` header. The gateway turns
 * the hold into an order waiting for payment (`orders.status = PENDING_PAYMENT`) and opens the
 * payment transaction in the same call.
 */
export interface CreateOrderRequestDto {
  reservation_id: string;
  payment_method_code: string;
  /**
   * Total the buyer confirmed on screen. The gateway prices the hold again and refuses with
   * `BOOKING_PRICE_CHANGED` when its total differs, so the buyer never pays an amount not shown.
   */
  expected_payable_amount: number;
  /** Voucher shown on screen; refused with a `BOOKING_VOUCHER_*` code when it no longer applies. */
  voucher_code: string | null;
  /** The buyer ticked the purchase terms and the event's refund policy. */
  terms_accepted: true;
}

/** Assumed `data` of a created order: the order and the payment transaction to open. */
export interface CreatedOrderDto {
  order: {
    id: string;
    status: "PENDING_PAYMENT";
    payable_amount: number;
    /** UTC ISO 8601: end of the payment window (`orders.expires_at`). */
    expires_at: string;
  };
  payment: {
    transaction_id: string;
    method_code: string;
    provider: PaymentProvider;
    status: "PENDING";
    /** Provider page the browser opens to pay (`payment_transactions.pay_url`). */
    pay_url: string;
    expires_at: string;
  };
}

/**
 * `details[0]` of `BOOKING_PRICE_CHANGED` (409, booking 10): the total the gateway prices now. No
 * order was created, so the same hold can be sent again with the new `expectedPayableAmount`.
 */
export interface PriceChangedDetailDto {
  payableAmount: number;
}

export interface PaymentMethod {
  code: string;
  provider: PaymentProvider;
  displayName: string;
  iconUrl: string | null;
}

export interface CreatedOrder {
  orderId: string;
  transactionId: string | null;
  /** Provider page to open; null when the order needs no payment page (already paid). */
  payUrl: string | null;
  provider: PaymentProvider | null;
}

/**
 * `data` of `POST /api/v1/orders/{orderId}/payment-sessions` as Booking sends it (docs/09-apis/
 * requests/booking/13). The buyer is sent to `payUrl`; the redirect back proves nothing.
 */
export interface ApiPaymentSession {
  orderId: string;
  paymentTransactionId: string;
  methodCode: string;
  provider: PaymentProvider;
  status: string;
  payUrl: string;
  qrCodeUrl: string | null;
  deeplink: string | null;
  amount: number;
  currency: string;
  expiresAt: string;
}

// Payment result (TASK 10). The browser comes back from MoMo to the result page, which never trusts
// the redirect parameters: it asks the gateway for the order until the result is final. The
// payment notification from MoMo is the only proof of payment (booking-reservation-business 2.4).

/** Values of booking-service `orders.status`. */
export type OrderStatus = "DRAFT" | "PENDING_PAYMENT" | "PAID" | "CANCELLED" | "REFUNDED";

/** Values of payment-service `payment_transactions.status`. */
export type PaymentTransactionStatus = "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED" | "EXPIRED";

/** Values of payment-service `refunds.status`. */
export type RefundStatus = "PENDING" | "SUCCESS" | "FAILED";

/**
 * Assumed `data` of `GET /api/v1/orders/{id}` for the buyer who placed the order: the order with its
 * snapshot (event, session, items, totals), its latest payment transaction and, when the gateway
 * still keeps it, the hold it was created from.
 */
export interface OrderDto {
  id: string;
  status: OrderStatus;
  event: {
    id: string;
    slug: string;
    name: LocalizedTextDto;
    venue_name: LocalizedTextDto;
    venue_address: LocalizedTextDto;
  };
  /** UTC ISO 8601 instants of the session (`event_sessions.startsAt`, `endsAt`). */
  session: { id: string; starts_at: string; ends_at: string };
  items: CheckoutItemDto[];
  pricing: CheckoutPricingDto;
  /** Email the tickets are sent to (`orders.contact_email`). */
  contact_email: string | null;
  paid_at: string | null;
  /** Latest payment transaction of the order; null before one was opened. */
  payment: {
    transaction_id: string;
    provider: PaymentProvider;
    status: PaymentTransactionStatus;
  } | null;
  /**
   * Hold the order was created from, while the gateway still keeps it for the buyer (a failed or
   * cancelled payment within the hold time); null once released or turned into sold tickets.
   */
  reservation: { id: string; expires_at: string } | null;
  /** Refund opened for the order, e.g. the automatic 100% refund of a late payment (`refunds`). */
  refund: { status: RefundStatus; refund_amount: number } | null;
}

/** What the result page shows for an order; see `toPaymentResult`. */
export type PaymentResult =
  /** No final answer yet: MoMo has not confirmed, or the gateway is in its grace period. */
  | { kind: "pending" }
  | { kind: "paid" }
  /**
   * The payment failed, the buyer cancelled it on MoMo or its payment window ran out. `hold` is the
   * hold the gateway still keeps (pay again), or null once the tickets were released (choose again).
   */
  | { kind: "failed"; reason: "failed" | "cancelled" | "expired"; hold: Reservation | null }
  /**
   * MoMo confirmed the payment after the hold had ended and the tickets were no longer available:
   * the gateway refunds 100% automatically (pricing-fee-business 7).
   */
  | { kind: "lateRefund"; refundAmount: number; isRefunded: boolean };

/** One order on the result page, localized for the current UI language. */
export interface PaymentOrder {
  id: string;
  event: { id: string; slug: string; name: string; venueName: string; venueAddress: string };
  sessionId: string;
  sessionStartsAt: string;
  sessionEndsAt: string;
  lines: CheckoutLine[];
  pricing: CheckoutPricing;
  contactEmail: string | null;
  result: PaymentResult;
  /** Name of the payment method the buyer paid with ("Ví MoMo"); null when the order has none yet. */
  paymentMethodName: string | null;
  /** Payment page of an order still waiting for payment; null once there is none to open. */
  continuePayment: { payUrl: string; expiresAt: string | null } | null;
  /** Gateway clock minus browser clock, to tell whether `continuePayment` is still open. */
  clockOffsetMs: number;
}
