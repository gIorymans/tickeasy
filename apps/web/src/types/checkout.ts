import type { LocalizedTextDto } from "./catalog";
import type { RefundPolicyDto } from "./event-detail";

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

// Real Booking payloads (docs/09-apis/requests/booking/06..09): camelCase, `CheckoutResponse` of
// the Booking service, answered by GET checkout and by PUT recipient / PUT and DELETE voucher.

export interface CheckoutTicketResponseDto {
  /** Null for a general admission ticket. */
  seatId: string | null;
  seatLabel: string | null;
  salePrice: number;
  priceTierId: string | null;
}

export interface CheckoutLineResponseDto {
  ticketTypeId: string;
  ticketTypeName: LocalizedTextDto;
  seatType: "GA" | "NUMBERED";
  quantity: number;
  listPrice: number;
  tickets: CheckoutTicketResponseDto[];
  subtotalAmount: number;
  groupDiscountId: string | null;
  groupDiscountAmount: number;
}

export interface CheckoutRecipientResponseDto {
  /** Not required to save a recipient. */
  fullName: string | null;
  email: string;
  phone: string;
  identityNumber: string | null;
}

export interface CheckoutVoucherResponseDto {
  code: string;
  sponsorType: "ORGANIZER" | "PLATFORM";
  discountType: "PERCENTAGE" | "FIXED_AMOUNT";
  discountValue: number;
  maxDiscountAmount: number | null;
  /** False when the held voucher no longer applies; `discountAmount` is then 0. */
  applicable: boolean;
  /** Error code the voucher would get when applied now. */
  unavailableCode: string | null;
  discountAmount: number;
}

export interface CheckoutResponseDto {
  reservationId: string;
  eventId: string;
  eventSlug: string;
  sessionId: string;
  status: "HELD" | "RELEASED" | "EXPIRED";
  expiresAt: string;
  remainingSeconds: number;
  currency: string;
  eventName: LocalizedTextDto;
  /** Null when Catalog sent no venue. */
  venueName: LocalizedTextDto | null;
  sessionNo: number;
  sessionStartsAt: string;
  recipientIdentityRequired: boolean;
  lines: CheckoutLineResponseDto[];
  recipient: CheckoutRecipientResponseDto | null;
  voucher: CheckoutVoucherResponseDto | null;
  subtotalAmount: number;
  groupDiscountAmount: number;
  voucherDiscountAmount: number;
  totalAmount: number;
}

/** Assumed body of `PUT /api/v1/reservations/{id}/voucher`; a new code replaces the current one. */
export interface ApplyVoucherRequestDto {
  code: string;
}

/**
 * `details[0]` of `BOOKING_VOUCHER_NOT_STARTED`, `BOOKING_VOUCHER_EXPIRED` and
 * `BOOKING_VOUCHER_MIN_ORDER_NOT_MET` (booking 08): the voucher window and minimum, whichever the
 * refusal is about.
 */
export interface VoucherWindowDetailDto {
  /** UTC ISO 8601. */
  validFrom?: string | null;
  /** UTC ISO 8601. */
  validUntil?: string | null;
  /** VND integer the eligible tickets must reach before discounts. */
  minOrderAmount?: number | null;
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
  /** `applicable` is false when the held voucher no longer applies (paused, expired...): it takes nothing off. */
  voucher: { code: string; discount: number; applicable?: boolean } | null;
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
    /** Empty when the booking context of this session is not at hand: the checkout API has no venue. */
    venueName: string;
    isIdentityCheckRequired: boolean;
  };
  sessionId: string;
  sessionStartsAt: string;
  lines: CheckoutLine[];
  pricing: CheckoutPricing;
  recipient: Recipient | null;
}
