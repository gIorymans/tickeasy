import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import {
  mockApplyVoucher,
  mockGetCheckout,
  mockRemoveVoucher,
  mockSaveRecipient,
  mockUpdateProfileContact,
} from "@/mocks/checkout.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { AccountDto } from "@/types/account";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  Checkout,
  CheckoutDto,
  CheckoutItemDto,
  CheckoutLine,
  CheckoutPricing,
  CheckoutPricingDto,
  Recipient,
  RecipientDto,
} from "@/types/checkout";
import { toRefundPolicy } from "./event-detail-service";
import { toAccount } from "./session-service";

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

function toCheckout(dto: CheckoutDto, locale: AppLocale): Checkout {
  return {
    reservationId: dto.reservation_id,
    event: {
      id: dto.event.id,
      slug: dto.event.slug,
      name: dto.event.name[locale],
      venueName: dto.event.venue_name[locale],
      isIdentityCheckRequired: dto.event.is_identity_check_required,
      refundPolicy: toRefundPolicy(dto.event.refund_policy),
    },
    sessionId: dto.session.id,
    sessionStartsAt: dto.session.starts_at,
    lines: toCheckoutLines(dto.items, locale),
    isFreeOrder: dto.items.length > 0 && dto.items.every((item) => item.sale_price === 0),
    pricing: toCheckoutPricing(dto.pricing),
    recipient: dto.recipient && toRecipient(dto.recipient),
  };
}

/**
 * Tickets, prices and saved recipient of one hold, priced by the gateway (early-bird prices, group
 * discounts, the applied voucher). Assumed contract: `GET /api/v1/reservations/{id}/checkout`.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once the hold expired or was released, or
 *   any gateway failure
 */
export async function fetchCheckout(params: {
  reservationId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<Checkout> {
  const { reservationId, locale, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetCheckout(reservationId), signal)
    : await apiRequest<CheckoutDto, ServerTimeMeta>(reservationPath(reservationId, "checkout"), { signal });
  return toCheckout(response.data, locale);
}

/**
 * Applies a voucher to the hold; a new code replaces the current one (one voucher per order,
 * discount-promotion-business 3.2). Assumed contract: `PUT /api/v1/reservations/{id}/voucher`.
 * @returns the new totals
 * @throws ApiError a `BOOKING_VOUCHER_*` refusal, `BOOKING_RESERVATION_NOT_FOUND` (404), or any
 *   gateway failure
 */
export async function applyVoucher(reservationId: string, code: string): Promise<CheckoutPricing> {
  const body = { code };
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockApplyVoucher(reservationId, body))
    : await apiRequest<CheckoutPricingDto>(reservationPath(reservationId, "voucher"), {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
  return toCheckoutPricing(response.data);
}

/**
 * Removes the voucher of the hold. Assumed contract: `DELETE /api/v1/reservations/{id}/voucher`,
 * answering the new totals.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404), or any gateway failure
 */
export async function removeVoucher(reservationId: string): Promise<CheckoutPricing> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockRemoveVoucher(reservationId))
    : await apiRequest<CheckoutPricingDto>(reservationPath(reservationId, "voucher"), { method: "DELETE" });
  return toCheckoutPricing(response.data);
}

/**
 * Saves the ticket recipient on the hold, so step 3 creates the order with it. Assumed contract:
 * `PUT /api/v1/reservations/{id}/recipient`; the gateway checks the formats again.
 * @throws ApiError `BOOKING_RECIPIENT_INVALID` (422) with the bad fields in `details`,
 *   `BOOKING_RESERVATION_NOT_FOUND` (404), or any gateway failure
 */
export async function saveRecipient(reservationId: string, recipient: Recipient): Promise<Recipient> {
  const body: RecipientDto = {
    full_name: recipient.fullName,
    email: recipient.email,
    phone: recipient.phone,
    id_card_number: recipient.idCardNumber,
  };
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSaveRecipient(reservationId, body))
    : await apiRequest<RecipientDto>(reservationPath(reservationId, "recipient"), {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
  return toRecipient(response.data);
}

/**
 * "Cập nhật vào hồ sơ của tôi": copies the recipient's name and phone into the account profile.
 * The email stays as it is, because it identifies the account and changing it needs an email code
 * (account-authorization-business 2.1). Contract: `PATCH /api/v1/accounts/me`.
 * @throws ApiError any gateway failure
 */
export async function updateProfileContact(contact: { fullName: string | null; phone: string }) {
  const body: Pick<AccountDto, "full_name" | "phone"> = { full_name: contact.fullName, phone: contact.phone };
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockUpdateProfileContact(body))
    : await apiRequest<AccountDto>(API_PATHS.currentAccount, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
  return toAccount(response.data);
}
