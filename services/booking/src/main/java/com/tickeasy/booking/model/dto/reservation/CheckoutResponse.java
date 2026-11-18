package com.tickeasy.booking.model.dto.reservation;

import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Checkout summary of a held reservation (booking step 2), priced by the server so the client never
 * computes totals. Buyers pay the ticket price only: platform and payment fees are borne by the
 * organizer (pricing-fee-business 2.1), so there is no fee line.
 *
 * @param subtotalAmount sum of the ticket prices after early bird tiers, before discounts
 * @param groupDiscountAmount automatic group discounts, funded by the organizer
 * @param voucherDiscountAmount discount of the applied voucher, 0 without one or while it does not
 *     apply
 * @param totalAmount {@code subtotalAmount - groupDiscountAmount - voucherDiscountAmount}, never
 *     negative
 * @param eventSlug slug of the event from the Catalog read model, for the event page link
 * @param venueName venue of the event, null when Catalog sent none
 * @param recipient null until the buyer enters it; {@code fullName} is null when not given
 * @param voucher null without a voucher
 */
public record CheckoutResponse(
    UUID reservationId,
    UUID eventId,
    String eventSlug,
    String sessionId,
    ReservationStatus status,
    Instant expiresAt,
    long remainingSeconds,
    String currency,
    LocalizedText eventName,
    LocalizedText venueName,
    int sessionNo,
    Instant sessionStartsAt,
    boolean recipientIdentityRequired,
    List<Line> lines,
    Recipient recipient,
    AppliedVoucher voucher,
    long subtotalAmount,
    long groupDiscountAmount,
    long voucherDiscountAmount,
    long totalAmount) {

  /**
   * Tickets of one ticket type.
   *
   * @param listPrice list price of the ticket type when it was held
   * @param subtotalAmount sum of the ticket sale prices
   * @param groupDiscountId group discount applied to the line, null when none applies
   */
  public record Line(
      String ticketTypeId,
      LocalizedText ticketTypeName,
      SeatType seatType,
      int quantity,
      long listPrice,
      List<Ticket> tickets,
      long subtotalAmount,
      String groupDiscountId,
      long groupDiscountAmount) {}

  /**
   * One ticket at its current price.
   *
   * @param seatId null for a general admission ticket
   * @param salePrice early bird price when a tier applies, else the list price
   * @param priceTierId early bird tier giving the sale price, null for the list price
   */
  public record Ticket(String seatId, String seatLabel, long salePrice, String priceTierId) {}

  /** Who receives the tickets; {@code identityNumber} is set only when the event requires it. */
  public record Recipient(String fullName, String email, String phone, String identityNumber) {}

  /**
   * The voucher whose use the reservation holds.
   *
   * @param applicable false when the voucher no longer applies (paused, expired or the prices
   *     changed); the use stays held until the buyer removes or replaces it
   * @param unavailableCode error code the voucher would get when applied now, null while it applies
   * @param discountAmount 0 while the voucher does not apply
   */
  public record AppliedVoucher(
      String code,
      Voucher.SponsorType sponsorType,
      Voucher.DiscountType discountType,
      long discountValue,
      Long maxDiscountAmount,
      boolean applicable,
      String unavailableCode,
      long discountAmount) {}
}
