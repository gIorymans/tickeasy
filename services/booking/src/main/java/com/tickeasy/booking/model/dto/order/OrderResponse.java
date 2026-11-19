package com.tickeasy.booking.model.dto.order;

import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * An order of the signed-in buyer with its tickets and the amounts fixed when it was created.
 *
 * @param venueName null when the event is not in the read model or Catalog sent no venue
 * @param venueAddress same as {@code venueName}
 * @param sessionEndAt end of the session, null when the session is no longer in the read model
 * @param expiresAt end of the payment time, the hold expiry of the reservation; after it the order
 *     waits a grace period for a late payment result before it is cancelled
 * @param remainingSeconds seconds left to pay, 0 once the order is not {@code PENDING_PAYMENT} or
 *     the time has ended
 * @param subtotalAmount ticket prices after early bird tiers, before discounts
 * @param organizerDiscountAmount group discounts and organizer voucher
 * @param platformDiscountAmount platform voucher
 * @param voucherCode code of the applied voucher, null without one
 * @param payableAmount {@code subtotalAmount - organizerDiscountAmount - platformDiscountAmount}
 * @param serverTime server clock when the response was built, for countdowns against {@code
 *     expiresAt}
 * @param payment payment status, method and link, null when Payment has no transaction for the
 *     order or when it cannot answer
 */
public record OrderResponse(
    UUID orderId,
    UUID reservationId,
    Order.Status status,
    UUID eventId,
    LocalizedText eventName,
    LocalizedText venueName,
    LocalizedText venueAddress,
    UUID sessionId,
    Integer sessionNo,
    Instant sessionStartAt,
    Instant sessionEndAt,
    Instant createdAt,
    Instant expiresAt,
    long remainingSeconds,
    Instant paidAt,
    Instant cancelledAt,
    String currency,
    Recipient recipient,
    String voucherCode,
    long subtotalAmount,
    long organizerDiscountAmount,
    long platformDiscountAmount,
    long discountAmount,
    long payableAmount,
    List<Item> items,
    Instant serverTime,
    Payment payment) {

  /** Who receives the tickets. */
  public record Recipient(String fullName, String email, String phone) {}

  /**
   * How the order is paid, from the successful, else the latest pending, else the latest payment
   * transaction.
   *
   * @param status {@code PENDING}, {@code SUCCESS}, {@code FAILED}, {@code CANCELLED} or {@code
   *     EXPIRED}
   * @param methodCode payment_methods.code, e.g. MOMO_WALLET
   * @param methodName display name of the method
   * @param providerTransId provider transaction id, set once the order is paid
   * @param payUrl link to continue the payment, set only while the order awaits payment
   * @param expiresAt expiry of {@code payUrl}, set only while the order awaits payment
   */
  public record Payment(
      String status,
      String methodCode,
      String methodName,
      String providerTransId,
      String payUrl,
      Instant expiresAt) {}

  /**
   * One ticket of the order.
   *
   * @param quantity tickets of this item, always 1: every ticket of the order is its own item
   * @param seatId null for a general admission ticket
   * @param salePrice early bird price when a tier applied, else the list price
   * @param discountAllocated share of the group discount and voucher given to this ticket
   * @param paidPrice {@code salePrice - discountAllocated}
   * @param ticketId issued ticket of this item, null until the order is paid and Ticketing has
   *     issued it
   * @param ticketStatus status of the issued ticket (Ticketing), null together with {@code
   *     ticketId}
   */
  public record Item(
      UUID orderItemId,
      UUID ticketTypeId,
      String ticketTypeName,
      SeatType seatType,
      int quantity,
      String seatId,
      String seatLabel,
      long listPrice,
      long salePrice,
      long discountAllocated,
      long paidPrice,
      OrderItem.Status status,
      UUID ticketId,
      String ticketStatus) {}
}
