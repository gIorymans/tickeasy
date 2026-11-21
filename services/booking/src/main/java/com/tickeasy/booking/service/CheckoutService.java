package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.reservation.ApplyVoucherRequest;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.UpdateRecipientRequest;
import java.util.UUID;

/**
 * Booking step 2 on a held reservation (ticket-reservation-flow.md 1.3 before the order): ticket
 * recipient, voucher and the price summary. Everything stays in the reservation hash in Redis until
 * the order is created. Every call answers 409 {@code BOOKING_RESERVATION_EXPIRED} or {@code
 * BOOKING_RESERVATION_RELEASED} once the hold has ended and 404 {@code
 * BOOKING_RESERVATION_NOT_FOUND} for a missing or foreign reservation.
 */
public interface CheckoutService {

  /**
   * Prices the reservation with its current early bird tiers, group discounts and voucher.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_SESSION_NOT_FOUND} when
   *     the session left the read model
   */
  CheckoutResponse getCheckout(UUID accountId, UUID reservationId);

  /**
   * Sets the ticket recipient, replacing the previous one.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     BOOKING_RECIPIENT_IDENTITY_REQUIRED} when the event checks identities and none is given
   */
  CheckoutResponse updateRecipient(
      UUID accountId, UUID reservationId, UpdateRecipientRequest request);

  /**
   * Applies a voucher and holds one of its uses until the reservation ends, replacing the voucher
   * applied before. Applying the voucher already applied changes nothing.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_VOUCHER_NOT_FOUND},
   *     {@code BOOKING_VOUCHER_PAUSED}, {@code BOOKING_VOUCHER_NOT_STARTED}, {@code
   *     BOOKING_VOUCHER_EXPIRED}, {@code BOOKING_VOUCHER_EVENT_NOT_APPLICABLE}, {@code
   *     BOOKING_VOUCHER_FREE_ORDER}, {@code BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE}, {@code
   *     BOOKING_VOUCHER_NOT_COMBINABLE}, {@code BOOKING_VOUCHER_MIN_ORDER_NOT_MET}, {@code
   *     BOOKING_VOUCHER_EXHAUSTED} or {@code BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED}
   */
  CheckoutResponse applyVoucher(UUID accountId, UUID reservationId, ApplyVoucherRequest request);

  /** Removes the voucher and gives its use back. Idempotent without a voucher. */
  CheckoutResponse removeVoucher(UUID accountId, UUID reservationId);
}
