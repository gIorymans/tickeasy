package com.tickeasy.booking.service.support;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;

/** Sale window rules shared by the booking context and reservations. */
public final class SaleRules {

  /**
   * Order statuses whose tickets count against the account limit, together with the tickets of the
   * active hold (ticket-reservation-flow.md 2.3).
   */
  public static final List<Order.Status> LIMITED_ORDER_STATUSES =
      List.of(Order.Status.PAID, Order.Status.PENDING_PAYMENT);

  private SaleRules() {}

  /**
   * Why no hold can be placed in the session now.
   *
   * @return the error a hold would get, or null when the session is on sale
   */
  public static ErrorCode saleBlocker(SessionBookingSnapshot session, Instant now) {
    boolean eventSellable =
        session.eventStatus() == EventStatus.APPROVED
            || session.eventStatus() == EventStatus.PUBLISHED;
    boolean sessionSellable =
        session.sessionStatus() == EventSessionStatus.SCHEDULED && now.isBefore(session.startsAt());
    if (!eventSellable || !sessionSellable) {
      return ErrorCode.BOOKING_SESSION_NOT_ON_SALE;
    }
    if (session.salesPaused()) {
      return ErrorCode.BOOKING_SALES_PAUSED;
    }
    if (now.isBefore(session.saleStartAt())) {
      return ErrorCode.BOOKING_SALE_NOT_STARTED;
    }
    if (!now.isBefore(session.saleEndAt())) {
      return ErrorCode.BOOKING_SALE_ENDED;
    }
    return null;
  }

  /** Whether now is inside the ticket type's own sale window. */
  public static boolean ticketTypeOnSale(
      SessionBookingSnapshot.TicketType ticketType, Instant now) {
    return !now.isBefore(ticketType.saleStartAt()) && now.isBefore(ticketType.saleEndAt());
  }

  /** Account limit of the event; a null sales policy limit keeps the platform default. */
  public static int accountLimit(SessionBookingSnapshot session, int platformDefault) {
    Integer limit = session.maxTicketsPerAccount();
    return limit == null ? platformDefault : limit;
  }
}
