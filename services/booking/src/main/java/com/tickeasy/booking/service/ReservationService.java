package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import java.util.UUID;

/**
 * Phase 1 of a purchase: temporary holds kept only in Redis (ticket-reservation-flow.md 1.2 and
 * 1.5). An account has at most one hold per event; it locks numbered seats and deducts GA stock for
 * {@code tickeasy.booking.reservation.hold-ttl}.
 */
public interface ReservationService {

  /**
   * Validates the selection against the read model, the sale window, the per-order and account
   * limits and the orphan seat rule, then holds everything atomically.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_ITEMS_REQUIRED}, {@code
   *     BOOKING_SEAT_DUPLICATED}, {@code BOOKING_TICKET_TYPE_DUPLICATED}, {@code
   *     BOOKING_SESSION_NOT_FOUND}, {@code BOOKING_SESSION_NOT_ON_SALE}, {@code
   *     BOOKING_SALES_PAUSED}, {@code BOOKING_SALE_NOT_STARTED}, {@code BOOKING_SALE_ENDED}, {@code
   *     BOOKING_SEAT_NOT_FOUND}, {@code BOOKING_TICKET_TYPE_NOT_FOUND}, {@code
   *     BOOKING_TICKET_TYPE_NOT_GA}, {@code BOOKING_TICKET_TYPE_NOT_ON_SALE}, {@code
   *     BOOKING_MAX_PER_ORDER_EXCEEDED}, {@code BOOKING_RESERVATION_ALREADY_ACTIVE}, {@code
   *     BOOKING_TICKET_LIMIT_EXCEEDED}, {@code BOOKING_ORPHAN_SEAT}, {@code
   *     BOOKING_SEAT_UNAVAILABLE}, {@code BOOKING_TICKETS_SOLD_OUT} or {@code
   *     BOOKING_INVENTORY_UNAVAILABLE}
   */
  ReservationResponse create(UUID accountId, CreateReservationRequest request);

  /**
   * Reads a reservation of the account.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_RESERVATION_NOT_FOUND}
   *     when it is missing, purged after its retention or owned by another account
   */
  ReservationResponse get(UUID accountId, UUID reservationId);

  /**
   * Releases a held reservation at once. Idempotent: releasing a reservation that is already
   * released or expired returns it unchanged.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_RESERVATION_NOT_FOUND}
   */
  ReservationResponse release(UUID accountId, UUID reservationId);
}
