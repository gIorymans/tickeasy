import type { CheckoutPricingDto } from "./checkout";

// Assumed gateway payloads of booking step 3 (FR25). docs/03-architecture has no reservation or
// payment flow yet (ticket-reservation-flow.md is empty), so the contract is inferred from
// payment-service (`payment_methods`, `payment_transactions`) and booking-service (`orders`).

/** Values of payment-service `payment_methods.provider`. */
export type PaymentProvider = "MOMO" | "VNPAY" | "FAKE_PROVIDER";

/** `GET /api/v1/payment-methods`: one row of `payment_methods`. */
export interface PaymentMethodDto {
  code: string;
  provider: PaymentProvider;
  /** Brand name as configured (`display_name`), e.g. "MoMo"; not translated. */
  display_name: string;
  icon_url: string | null;
  display_order: number;
  /** Disabled methods are never offered to the buyer. */
  is_active: boolean;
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

/** Assumed `details[0]` of `BOOKING_PRICE_CHANGED` (409): the totals the gateway priced now. */
export type PriceChangedDetailDto = CheckoutPricingDto;

export interface PaymentMethod {
  code: string;
  provider: PaymentProvider;
  displayName: string;
  iconUrl: string | null;
}

export interface CreatedOrder {
  orderId: string;
  transactionId: string;
  payUrl: string;
}
