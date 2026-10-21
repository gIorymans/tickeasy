import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { EMAIL_PATTERN, ID_CARD_NUMBER_PATTERN, normalizePhone, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import type { AccountDto } from "@/types/account";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  ApplyVoucherRequestDto,
  CheckoutDto,
  CheckoutItemDto,
  CheckoutPricingDto,
  RecipientDto,
  RecipientField,
  RecipientInvalidDetailDto,
  VoucherExpiredDetailDto,
  VoucherMinOrderDetailDto,
  VoucherNotStartedDetailDto,
} from "@/types/checkout";
import type { EventDetailDto, TicketClassDto } from "@/types/event-detail";
import {
  fail,
  liveReservations,
  readScenario,
  readState,
  requireSession,
  serverMeta,
  toReservationDto,
  writeState,
  type MockBookingState,
  type StoredReservation,
} from "./booking.mock";
import { assertMockSession, mockUpdateCurrentAccount } from "./session.mock";

// Mock of booking step 2: prices a hold the way booking-service would (early-bird prices, group
// discounts, one voucher), keeps the applied voucher and the recipient on the hold, and plays the
// voucher refusals listed in discount-promotion-business 3.1 and 3.2. State lives in the booking
// mock storage, so /dev/mock resets it together with the holds.

interface MockVoucher {
  code: string;
  /** What the code shows when tried, for the /dev/mock page. */
  label: string;
  discountType: "PERCENTAGE" | "FIXED_AMOUNT";
  /** Percent, or VND integer. */
  value: number;
  /** Cap of a percentage discount (discount-promotion-business 1.2). */
  maxDiscount: number | null;
  /** The eligible tickets must reach this amount before discounts. */
  minOrderAmount: number;
  validFrom: string | null;
  validUntil: string | null;
  isExhausted: boolean;
  isUsedByAccount: boolean;
  /** Ticket classes in scope; null for the whole event. */
  isEligible: ((ticketClass: TicketClassDto) => boolean) | null;
  /** Organizer ticked "not with early-bird prices" (rule 3.2). */
  excludesEarlyBird: boolean;
}

function voucher(code: string, label: string, fields: Partial<Omit<MockVoucher, "code" | "label">>): MockVoucher {
  return {
    code,
    label,
    discountType: "FIXED_AMOUNT",
    value: 50_000,
    maxDiscount: null,
    minOrderAmount: 0,
    validFrom: "2026-09-01T00:00:00Z",
    validUntil: "2026-12-31T16:59:59Z",
    isExhausted: false,
    isUsedByAccount: false,
    isEligible: null,
    excludesEarlyBird: false,
    ...fields,
  };
}

const MOCK_VOUCHERS: MockVoucher[] = [
  voucher("TICKEASY10", "Hợp lệ: giảm 10%, tối đa 100.000 ₫", {
    discountType: "PERCENTAGE",
    value: 10,
    maxDiscount: 100_000,
  }),
  voucher("GIAM50K", "Giảm 50.000 ₫ cho đơn từ 500.000 ₫ (đơn nhỏ hơn: chưa đạt giá trị tối thiểu)", {
    value: 50_000,
    minOrderAmount: 500_000,
  }),
  voucher("VIPONLY", "Giảm 20% tối đa 300.000 ₫, chỉ cho hạng VIP (hạng khác: không áp dụng cho hạng vé)", {
    discountType: "PERCENTAGE",
    value: 20,
    maxDiscount: 300_000,
    isEligible: (ticketClass) => ticketClass.name.en.includes("VIP"),
  }),
  voucher("KHONGCONGDON", "Giảm 100.000 ₫, không dùng cùng giá ưu đãi (thử với Ghế hạng B hoặc Vé VIP hội nghị)", {
    value: 100_000,
    excludesEarlyBird: true,
  }),
  voucher("SAPMOBAN", "Chưa đến thời gian hiệu lực", { validFrom: "2026-12-01T01:00:00Z" }),
  voucher("HETHAN2025", "Đã hết hạn", { validFrom: "2025-01-01T00:00:00Z", validUntil: "2025-12-31T16:59:59Z" }),
  voucher("HETLUOT", "Đã hết lượt sử dụng", { isExhausted: true }),
  voucher("DADUNG", "Tài khoản đã dùng mã này", { isUsedByAccount: true }),
];

/** Codes and what they show, listed on /dev/mock; any other code does not exist. */
export const MOCK_VOUCHER_CODES: { code: string; label: string }[] = MOCK_VOUCHERS.map(({ code, label }) => ({
  code,
  label,
}));

function isEarlyBirdActive(ticketClass: TicketClassDto, now: number): boolean {
  const offer = ticketClass.early_bird;
  if (!offer) return false;
  const isBeforeEnd = offer.ends_at === null || now < Date.parse(offer.ends_at);
  const hasStock = offer.remaining_quantity === null || offer.remaining_quantity > 0;
  return isBeforeEnd && hasStock;
}

interface PricedItem {
  item: CheckoutItemDto;
  ticketClass: TicketClassDto;
  isEarlyBird: boolean;
}

function priceItems(
  state: MockBookingState,
  event: EventDetailDto,
  reservation: StoredReservation,
  now: number,
): PricedItem[] {
  return toReservationDto(event, reservation).items.flatMap((entry) => {
    const ticketClass = event.ticket_classes.find((item) => item.id === entry.ticket_class_id);
    if (!ticketClass) return [];
    const isEarlyBird = isEarlyBirdActive(ticketClass, now);
    const adjustment = state.priceAdjustments[ticketClass.id] ?? 0;
    const salePrice =
      (isEarlyBird && ticketClass.early_bird ? ticketClass.early_bird.price : ticketClass.price) + adjustment;
    return [
      {
        ticketClass,
        isEarlyBird,
        item: {
          ticket_class_id: ticketClass.id,
          ticket_class_name: ticketClass.name,
          seat_id: entry.seat_id,
          seat_label: entry.seat_label,
          quantity: entry.quantity,
          list_price: ticketClass.price + adjustment,
          sale_price: salePrice,
          amount: salePrice * entry.quantity,
        },
      },
    ];
  });
}

/** Group discount of each class whose ticket count reaches the organizer's minimum (rule 1.3). */
function groupDiscount(items: PricedItem[]): number {
  const byClass = new Map<string, { ticketClass: TicketClassDto; count: number; amount: number }>();
  for (const { item, ticketClass } of items) {
    const entry = byClass.get(ticketClass.id) ?? { ticketClass, count: 0, amount: 0 };
    entry.count += item.quantity;
    entry.amount += item.amount;
    byClass.set(ticketClass.id, entry);
  }
  let total = 0;
  for (const { ticketClass, count, amount } of byClass.values()) {
    const rule = ticketClass.group_discount;
    if (!rule || count < rule.min_quantity) continue;
    total +=
      rule.discount_type === "PERCENTAGE"
        ? Math.floor((amount * rule.discount_value) / 100)
        : Math.min(rule.discount_value, amount);
  }
  return total;
}

function eligibleItems(code: MockVoucher, items: PricedItem[]): PricedItem[] {
  return code.isEligible ? items.filter(({ ticketClass }) => code.isEligible?.(ticketClass)) : items;
}

/**
 * Checks a code against the hold in the order the gateway is assumed to use, then returns the
 * discount on the eligible tickets.
 * @throws ApiError one of the `BOOKING_VOUCHER_*` refusals
 */
function evaluateVoucher(
  state: MockBookingState,
  rawCode: string,
  items: PricedItem[],
  now: number,
): { code: string; discount: number } {
  const code = MOCK_VOUCHERS.find((item) => item.code === rawCode.trim().toUpperCase());
  if (!code) fail(API_ERROR_CODES.voucherNotFound, "Voucher not found", 404);
  if (code.validFrom && now < Date.parse(code.validFrom)) {
    const detail: VoucherNotStartedDetailDto = { valid_from: code.validFrom };
    fail(API_ERROR_CODES.voucherNotStarted, "Voucher not started", 422, detail);
  }
  if (code.validUntil && now > Date.parse(code.validUntil)) {
    const detail: VoucherExpiredDetailDto = { valid_until: code.validUntil };
    fail(API_ERROR_CODES.voucherExpired, "Voucher expired", 422, detail);
  }
  if (code.isExhausted || state.exhaustedVoucherCodes.includes(code.code)) fail(API_ERROR_CODES.voucherUsageExhausted, "Voucher usage exhausted", 409);
  if (code.isUsedByAccount) fail(API_ERROR_CODES.voucherAlreadyUsed, "Voucher already used", 409);
  if (items.every(({ item }) => item.sale_price === 0)) {
    fail(API_ERROR_CODES.voucherFreeOrder, "Free orders take no voucher", 422);
  }

  const eligible = eligibleItems(code, items);
  if (eligible.length === 0) fail(API_ERROR_CODES.voucherClassNotEligible, "No eligible ticket class", 422);
  if (code.excludesEarlyBird && eligible.some(({ isEarlyBird }) => isEarlyBird)) {
    fail(API_ERROR_CODES.voucherNotCombinable, "Not combinable with early-bird prices", 422);
  }
  const base = eligible.reduce((sum, { item }) => sum + item.amount, 0);
  if (base < code.minOrderAmount) {
    const detail: VoucherMinOrderDetailDto = { min_order_amount: code.minOrderAmount };
    fail(API_ERROR_CODES.voucherMinOrderNotMet, "Minimum order not met", 422, detail);
  }

  const raw = code.discountType === "PERCENTAGE" ? Math.floor((base * code.value) / 100) : code.value;
  const capped = code.maxDiscount === null ? raw : Math.min(raw, code.maxDiscount);
  return { code: code.code, discount: Math.min(capped, base) };
}

function pricing(
  state: MockBookingState,
  items: PricedItem[],
  voucherCode: string | null,
  now: number,
): CheckoutPricingDto {
  const subtotal = items.reduce((sum, { item }) => sum + item.amount, 0);
  const group = groupDiscount(items);
  const applied = voucherCode ? evaluateVoucher(state, voucherCode, items, now) : null;
  const voucherDiscount = applied ? Math.min(applied.discount, subtotal - group) : 0;
  const discount = group + voucherDiscount;
  return {
    subtotal_amount: subtotal,
    group_discount_amount: group,
    voucher: applied ? { code: applied.code, discount_amount: voucherDiscount } : null,
    discount_amount: discount,
    payable_amount: Math.max(0, subtotal - discount),
  };
}

export function requireReservation(state: MockBookingState, reservationId: string): StoredReservation {
  const reservation = liveReservations(state).find((item) => item.id === reservationId);
  if (!reservation) fail(API_ERROR_CODES.reservationNotFound, `Reservation ${reservationId} not found`, 404);
  return reservation;
}

/** Current pricing of a hold; a voucher that stopped applying (e.g. it expired) is dropped. */
function currentPricing(state: MockBookingState, reservation: StoredReservation, items: PricedItem[], now: number) {
  const code = state.vouchers[reservation.id] ?? null;
  try {
    return pricing(state, items, code, now);
  } catch {
    // The gateway re-checks the voucher on every read; one that no longer applies is removed.
    delete state.vouchers[reservation.id];
    writeState(state);
    return pricing(state, items, null, now);
  }
}

/**
 * Totals of a hold as the gateway prices it right now; drops a voucher that stopped applying.
 * Shared with the step 3 mock, which compares them with the total the buyer confirmed.
 */
export function priceReservation(state: MockBookingState, reservation: StoredReservation): CheckoutPricingDto {
  const { event } = requireSession(reservation.sessionId);
  const now = Date.now();
  return currentPricing(state, reservation, priceItems(state, event, reservation, now), now);
}

/** Priced tickets of a hold, frozen into the order by the step 3 mock. */
export function priceReservationItems(state: MockBookingState, reservation: StoredReservation): CheckoutItemDto[] {
  const { event } = requireSession(reservation.sessionId);
  return priceItems(state, event, reservation, Date.now()).map(({ item }) => item);
}

/** Ticket class of the first ticket of a hold, for the `payment-price-changed` scenario. */
export function firstTicketClassId(reservation: StoredReservation): string | null {
  const { event } = requireSession(reservation.sessionId);
  return toReservationDto(event, reservation).items[0]?.ticket_class_id ?? null;
}

/**
 * Mock of `GET /api/v1/reservations/{id}/checkout`.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404), or 503 in the `checkout-error` scenario
 */
export function mockGetCheckout(reservationId: string): ApiResponse<CheckoutDto, ServerTimeMeta> {
  assertMockSession();
  if (readScenario() === "checkout-error") {
    throw new ApiError("BOOKING_UNAVAILABLE", "Mock checkout failure", 503);
  }
  const state = readState();
  const reservation = requireReservation(state, reservationId);
  const { event, sessionStartsAt } = requireSession(reservation.sessionId);
  const now = Date.now();
  const items = priceItems(state, event, reservation, now);

  return {
    data: {
      reservation_id: reservation.id,
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        venue_name: event.venue.name,
        is_identity_check_required: event.is_identity_check_required,
        refund_policy: event.refund_policy,
      },
      session: { id: reservation.sessionId, starts_at: sessionStartsAt },
      items: items.map(({ item }) => item),
      pricing: currentPricing(state, reservation, items, now),
      recipient: state.recipients[reservation.id] ?? null,
    },
    meta: serverMeta(),
  };
}

/**
 * Mock of `PUT /api/v1/reservations/{id}/voucher`: applies a code, replacing the current one.
 * @throws ApiError a `BOOKING_VOUCHER_*` refusal, `BOOKING_RESERVATION_NOT_FOUND` (404), or 500 in
 *   the `voucher-error` scenario
 */
export function mockApplyVoucher(reservationId: string, request: ApplyVoucherRequestDto): ApiResponse<CheckoutPricingDto> {
  assertMockSession();
  if (readScenario() === "voucher-error") fail("BOOKING_INTERNAL_ERROR", "Mock voucher failure", 500);
  const state = readState();
  const reservation = requireReservation(state, reservationId);
  const { event } = requireSession(reservation.sessionId);
  const now = Date.now();
  const result = pricing(state, priceItems(state, event, reservation, now), request.code, now);
  state.vouchers[reservation.id] = result.voucher?.code ?? request.code;
  writeState(state);
  return { data: result, meta: {} };
}

/**
 * Mock of `DELETE /api/v1/reservations/{id}/voucher`; idempotent.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404)
 */
export function mockRemoveVoucher(reservationId: string): ApiResponse<CheckoutPricingDto> {
  assertMockSession();
  const state = readState();
  const reservation = requireReservation(state, reservationId);
  const { event } = requireSession(reservation.sessionId);
  delete state.vouchers[reservation.id];
  writeState(state);
  const now = Date.now();
  return { data: pricing(state, priceItems(state, event, reservation, now), null, now), meta: {} };
}

/**
 * Mock of `PUT /api/v1/reservations/{id}/recipient`: checks the formats again and keeps the
 * recipient on the hold for step 3.
 * @throws ApiError `BOOKING_RECIPIENT_INVALID` (422), `BOOKING_RESERVATION_NOT_FOUND` (404), or 500
 *   in the `recipient-error` scenario
 */
export function mockSaveRecipient(reservationId: string, recipient: RecipientDto): ApiResponse<RecipientDto> {
  assertMockSession();
  if (readScenario() === "recipient-error") fail("BOOKING_INTERNAL_ERROR", "Mock recipient failure", 500);
  const state = readState();
  const reservation = requireReservation(state, reservationId);
  const { event } = requireSession(reservation.sessionId);

  const invalid: RecipientField[] = [];
  if (!EMAIL_PATTERN.test(recipient.email)) invalid.push("email");
  if (!PHONE_PATTERN.test(normalizePhone(recipient.phone))) invalid.push("phone");
  if (event.is_identity_check_required && !ID_CARD_NUMBER_PATTERN.test(recipient.id_card_number ?? "")) {
    invalid.push("id_card_number");
  }
  if (invalid.length > 0) {
    const details: RecipientInvalidDetailDto[] = invalid.map((field) => ({ field }));
    throw new ApiError(API_ERROR_CODES.recipientInvalid, "Invalid recipient", 422, details);
  }

  const saved: RecipientDto = {
    ...recipient,
    phone: normalizePhone(recipient.phone),
    id_card_number: event.is_identity_check_required ? recipient.id_card_number : null,
  };
  state.recipients[reservation.id] = saved;
  writeState(state);
  return { data: saved, meta: {} };
}

/**
 * Mock of `PATCH /api/v1/accounts/me` sent from step 2 ("Cập nhật vào hồ sơ của tôi").
 * @throws ApiError 500 in the `profile-error` scenario
 */
export function mockUpdateProfileContact(patch: Pick<AccountDto, "full_name" | "phone">): ApiResponse<AccountDto> {
  assertMockSession();
  if (readScenario() === "profile-error") fail("IDENTITY_INTERNAL_ERROR", "Mock profile failure", 500);
  return mockUpdateCurrentAccount(patch);
}
