import { API_PATHS, isMockApiDomain } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import {
  mockApplyVoucher,
  mockGetCheckout,
  mockRemoveVoucher,
  mockSaveRecipient,
  mockUpdateProfileContact,
} from "@/mocks/checkout.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  Checkout,
  CheckoutDto,
  CheckoutItemDto,
  CheckoutLine,
  CheckoutLineResponseDto,
  CheckoutPricing,
  CheckoutPricingDto,
  CheckoutRecipientResponseDto,
  CheckoutResponseDto,
  Recipient,
  RecipientDto,
} from "@/types/checkout";
import { toLocalizedText } from "./catalog-service";
import { IS_IDENTITY_MOCK, IDENTITY_API_PATHS } from "@/config/identity";
import { identityDataRequest } from "@/lib/identity/client";
import type { IdentityAccountDto } from "@/types/account";
import { toAccount, toIdentityAccount } from "./session-service";

/**
 * Booking step 2 calls the real gateway unless the app runs in mock mode and the "checkout" domain
 * is not listed in `NEXT_PUBLIC_API_REAL_DOMAINS`. The mock stays only because the payment mock
 * still reads its holds.
 */
const IS_CHECKOUT_MOCKED = isMockApiDomain("checkout");

const JSON_HEADERS = { "Content-Type": "application/json" };

function reservationPath(reservationId: string, child: string): string {
  return `${API_PATHS.reservations}/${encodeURIComponent(reservationId)}/${child}`;
}

export function toCheckoutPricing(dto: CheckoutPricingDto): CheckoutPricing {
  return {
    subtotal: dto.subtotal_amount,
    groupDiscount: dto.group_discount_amount,
    voucher: dto.voucher && { code: dto.voucher.code, discount: dto.voucher.discount_amount },
    discount: dto.discount_amount,
    payable: dto.payable_amount,
  };
}

/** Priced tickets of a hold or an order, localized for the UI language. */
export function toCheckoutLines(items: CheckoutItemDto[], locale: AppLocale): CheckoutLine[] {
  return items.map((item, index) => ({
    key: item.seat_id ?? `${item.ticket_class_id}:${index}`,
    ticketClassId: item.ticket_class_id,
    className: item.ticket_class_name[locale],
    seatLabel: item.seat_label,
    quantity: item.quantity,
    unitPrice: item.sale_price,
    amount: item.amount,
  }));
}

function toRecipient(dto: RecipientDto): Recipient {
  return {
    fullName: dto.full_name,
    email: dto.email,
    phone: dto.phone,
    idCardNumber: dto.id_card_number,
  };
}

/** Mock-only mapper: the snake_case shape the checkout mock answers with. */
function toCheckout(dto: CheckoutDto, locale: AppLocale): Checkout {
  return {
    reservationId: dto.reservation_id,
    event: {
      id: dto.event.id,
      slug: dto.event.slug,
      name: dto.event.name[locale],
      venueName: dto.event.venue_name[locale],
      isIdentityCheckRequired: dto.event.is_identity_check_required,
    },
    sessionId: dto.session.id,
    sessionStartsAt: dto.session.starts_at,
    lines: toCheckoutLines(dto.items, locale),
    pricing: toCheckoutPricing(dto.pricing),
    recipient: dto.recipient && toRecipient(dto.recipient),
  };
}

function toRealRecipient(dto: CheckoutRecipientResponseDto): Recipient {
  return { fullName: dto.fullName, email: dto.email, phone: dto.phone, idCardNumber: dto.identityNumber };
}

function toRealPricing(dto: CheckoutResponseDto): CheckoutPricing {
  return {
    subtotal: dto.subtotalAmount,
    groupDiscount: dto.groupDiscountAmount,
    voucher: dto.voucher && {
      code: dto.voucher.code,
      discount: dto.voucher.discountAmount,
      applicable: dto.voucher.applicable,
    },
    discount: dto.groupDiscountAmount + dto.voucherDiscountAmount,
    payable: dto.totalAmount,
  };
}

/**
 * One row per numbered seat and one per sale price of a general admission class, so a class whose
 * tickets sit in different early-bird tiers shows each price once. The group discount is a total,
 * not a row price (`pricing.groupDiscount`).
 */
function toRealLines(lines: CheckoutLineResponseDto[], locale: AppLocale): CheckoutLine[] {
  return lines.flatMap((line) => {
    const className = toLocalizedText(line.ticketTypeName, locale);
    const rows = new Map<string, CheckoutLine>();
    line.tickets.forEach((ticket, index) => {
      const key = ticket.seatId ?? `${line.ticketTypeId}:${ticket.salePrice}`;
      const row = rows.get(key);
      if (row) {
        row.quantity += 1;
        row.amount += ticket.salePrice;
        return;
      }
      rows.set(key, {
        key: ticket.seatId ? key : `${key}:${index}`,
        ticketClassId: line.ticketTypeId,
        className,
        seatLabel: ticket.seatLabel,
        quantity: 1,
        unitPrice: ticket.salePrice,
        amount: ticket.salePrice,
      });
    });
    return [...rows.values()];
  });
}

function toRealCheckout(dto: CheckoutResponseDto, locale: AppLocale): Checkout {
  return {
    reservationId: dto.reservationId,
    event: {
      id: dto.eventId,
      slug: dto.eventSlug,
      name: toLocalizedText(dto.eventName, locale),
      venueName: toLocalizedText(dto.venueName, locale),
      isIdentityCheckRequired: dto.recipientIdentityRequired,
    },
    sessionId: dto.sessionId,
    sessionStartsAt: dto.sessionStartsAt,
    lines: toRealLines(dto.lines, locale),
    pricing: toRealPricing(dto),
    recipient: dto.recipient && toRealRecipient(dto.recipient),
  };
}

/**
 * A hold that expired or was released answers 409 on these endpoints; the UI treats it like a
 * missing hold, so it is reported as `BOOKING_RESERVATION_NOT_FOUND`.
 */
async function checkoutRequest(path: string, init: RequestInit = {}): Promise<CheckoutResponseDto> {
  try {
    return (await apiRequest<CheckoutResponseDto>(path, init)).data;
  } catch (error) {
    if (
      isApiError(error) &&
      (error.code === API_ERROR_CODES.reservationExpired || error.code === API_ERROR_CODES.reservationReleased)
    ) {
      throw new ApiError(API_ERROR_CODES.reservationNotFound, error.message, 404, error.details);
    }
    throw error;
  }
}

/**
 * Tickets, prices and saved recipient of one hold, priced by the gateway (early-bird prices, group
 * discounts, the applied voucher): `GET /api/v1/reservations/{id}/checkout`.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` once the hold expired, was released or is not the
 *   buyer's, or any gateway failure
 */
export async function fetchCheckout(params: {
  reservationId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<Checkout> {
  const { reservationId, locale, signal } = params;
  if (IS_CHECKOUT_MOCKED) {
    const response = await withMockLatency(() => mockGetCheckout(reservationId), signal);
    return toCheckout(response.data, locale);
  }
  return toRealCheckout(await checkoutRequest(reservationPath(reservationId, "checkout"), { signal }), locale);
}

/**
 * Applies a voucher to the hold; a new code replaces the current one (one voucher per order,
 * discount-promotion-business 3.2): `PUT /api/v1/reservations/{id}/voucher`.
 * @returns the new totals
 * @throws ApiError a `BOOKING_VOUCHER_*` refusal, `BOOKING_RESERVATION_NOT_FOUND`, or any gateway
 *   failure
 */
export async function applyVoucher(reservationId: string, code: string): Promise<CheckoutPricing> {
  const body = { code };
  if (IS_CHECKOUT_MOCKED) {
    const response = await withMockLatency(() => mockApplyVoucher(reservationId, body));
    return toCheckoutPricing(response.data);
  }
  const data = await checkoutRequest(reservationPath(reservationId, "voucher"), {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  return toRealPricing(data);
}

/**
 * Removes the voucher of the hold and gives its use back, idempotent: `DELETE
 * /api/v1/reservations/{id}/voucher`, answering the new totals.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND`, or any gateway failure
 */
export async function removeVoucher(reservationId: string): Promise<CheckoutPricing> {
  if (IS_CHECKOUT_MOCKED) {
    const response = await withMockLatency(() => mockRemoveVoucher(reservationId));
    return toCheckoutPricing(response.data);
  }
  return toRealPricing(await checkoutRequest(reservationPath(reservationId, "voucher"), { method: "DELETE" }));
}

/**
 * Saves the ticket recipient on the hold, so step 3 creates the order with it:
 * `PUT /api/v1/reservations/{id}/recipient`; the gateway checks the formats again.
 * @throws ApiError a `BOOKING_RECIPIENT_*` refusal (one bad field per code),
 *   `BOOKING_RESERVATION_NOT_FOUND`, or any gateway failure
 */
export async function saveRecipient(reservationId: string, recipient: Recipient): Promise<Recipient> {
  if (IS_CHECKOUT_MOCKED) {
    const body: RecipientDto = {
      full_name: recipient.fullName,
      email: recipient.email,
      phone: recipient.phone,
      id_card_number: recipient.idCardNumber,
    };
    const response = await withMockLatency(() => mockSaveRecipient(reservationId, body));
    return toRecipient(response.data);
  }
  const data = await checkoutRequest(reservationPath(reservationId, "recipient"), {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      fullName: recipient.fullName,
      email: recipient.email,
      phone: recipient.phone,
      identityNumber: recipient.idCardNumber,
    }),
  });
  if (!data.recipient) {
    throw new ApiError(API_ERROR_CODES.invalidResponse, "Recipient missing from the response", 200);
  }
  return toRealRecipient(data.recipient);
}

/**
 * "Cập nhật vào hồ sơ của tôi": copies the recipient's name and phone into the account profile.
 * The email stays as it is, because it identifies the account and changing it needs an email code
 * (account-authorization-business 2.1). Contract: `PATCH /api/v1/accounts/me`.
 * @throws ApiError any gateway failure
 */
export async function updateProfileContact(contact: { fullName: string | null; phone: string }) {
  if (IS_IDENTITY_MOCK) {
    const response = await withMockLatency(() => mockUpdateProfileContact({ full_name: contact.fullName, phone: contact.phone }));
    return toAccount(response.data);
  }
  // The Identity service takes camelCase through the session BFF (same call as the profile page), not the dev gateway.
  const account = await identityDataRequest<IdentityAccountDto>(IDENTITY_API_PATHS.currentAccount, {
    method: "PATCH",
    body: JSON.stringify({ ...(contact.fullName ? { fullName: contact.fullName } : {}), phone: contact.phone }),
  });
  return toIdentityAccount(account);
}
