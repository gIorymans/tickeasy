import type { LocalizedTextDto } from "./catalog";
import type { RefundPolicy, RefundPolicyDto } from "./event-detail";

// Assumed gateway payloads of booking step 2 (FR23, FR24). docs/03-architecture has no reservation
// flow yet (ticket-reservation-flow.md is empty), so the contract is inferred from booking-service
// (`reservation`, `orders`, `vouchers`, `voucher_usages`) and discount-promotion-business 1 and 3.
// The gateway prices the hold: the client never adds up the payable total itself.

export interface CheckoutItemDto {
  ticket_class_id: string;
  ticket_class_name: LocalizedTextDto;
  /** Only for numbered seats. */
  seat_id: string | null;
  seat_label: string | null;
  quantity: number;
  /** Listed price of one ticket, VND integer (`order_items.list_price`). */
  list_price: number;
  /** Current price of one ticket before vouchers, e.g. the early-bird price (`order_items.sale_price`). */
  sale_price: number;
  /** `sale_price × quantity`, VND integer. */
  amount: number;
}

/** The single voucher applied to the hold (discount-promotion-business 3.2). */
export interface AppliedVoucherDto {
  /** Code as stored, upper case. */
  code: string;
  /** VND integer taken off by this voucher. */
  discount_amount: number;
}

/** Totals computed by the gateway; names follow booking-service `orders`. */
export interface CheckoutPricingDto {
  subtotal_amount: number;
  /** Assumed: automatic group discounts of the order (discount-promotion-business 1.3). */
  group_discount_amount: number;
  voucher: AppliedVoucherDto | null;
  /** Group discount plus voucher. */
  discount_amount: number;
  payable_amount: number;
}

/** Ticket recipient (booking-reservation-business 2.3); `orders.contact_*`. */
export interface RecipientDto {
  full_name: string | null;
  email: string;
  phone: string;
  /** Assumed: CCCD number, only for events with strict identity control. */
  id_card_number: string | null;
}

/** Assumed: `GET /api/v1/reservations/{id}/checkout`, everything step 2 needs for one hold. */
export interface CheckoutDto {
  reservation_id: string;
  event: {
    id: string;
    slug: string;
    name: LocalizedTextDto;
    venue_name: LocalizedTextDto;
    /** Assumed: the organizer asks for the attendee's CCCD number (booking-reservation-business 2.3). */
    is_identity_check_required: boolean;
    refund_policy: RefundPolicyDto;
  };
  session: { id: string; starts_at: string };
  items: CheckoutItemDto[];
  pricing: CheckoutPricingDto;
  /** Recipient saved on this hold by an earlier "Tiếp tục"; null until then. */
  recipient: RecipientDto | null;
}

/** Assumed body of `PUT /api/v1/reservations/{id}/voucher`; a new code replaces the current one. */
export interface ApplyVoucherRequestDto {
  code: string;
}

/** Assumed `details[0]` of `BOOKING_VOUCHER_NOT_STARTED` (422). */
export interface VoucherNotStartedDetailDto {
  /** UTC ISO 8601. */
  valid_from: string;
}

/** Assumed `details[0]` of `BOOKING_VOUCHER_EXPIRED` (422). */
export interface VoucherExpiredDetailDto {
  /** UTC ISO 8601. */
  valid_until: string;
}

/** Assumed `details[0]` of `BOOKING_VOUCHER_MIN_ORDER_NOT_MET` (422). */
export interface VoucherMinOrderDetailDto {
  /** VND integer the eligible tickets must reach before discounts. */
  min_order_amount: number;
}

/** Fields the gateway checks again when the recipient is saved. */
export type RecipientField = "full_name" | "email" | "phone" | "id_card_number";

/** Assumed `details[]` of `BOOKING_RECIPIENT_INVALID` (422): one entry per field with a bad format. */
export interface RecipientInvalidDetailDto {
  field: RecipientField;
}

export interface CheckoutPricing {
  subtotal: number;
  groupDiscount: number;
  voucher: { code: string; discount: number } | null;
  discount: number;
  payable: number;
}

export interface CheckoutLine {
  key: string;
  ticketClassId: string;
  className: string;
  seatLabel: string | null;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Recipient {
  fullName: string | null;
  email: string;
  phone: string;
  idCardNumber: string | null;
}

/** Step 2 data of one hold, localized for the current UI language. */
export interface Checkout {
  reservationId: string;
  event: {
    id: string;
    slug: string;
    name: string;
    venueName: string;
    isIdentityCheckRequired: boolean;
    refundPolicy: RefundPolicy;
  };
  sessionId: string;
  sessionStartsAt: string;
  lines: CheckoutLine[];
  /** True when every ticket costs 0 ₫: no voucher applies (discount-promotion-business 3.2). */
  isFreeOrder: boolean;
  pricing: CheckoutPricing;
  recipient: Recipient | null;
}
