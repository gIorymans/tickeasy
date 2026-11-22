package com.tickeasy.notification.service;

import com.tickeasy.notification.model.dto.TicketEmailReceiptResponse;
import java.util.UUID;

/** Resend of the ticket email of a paid order, asked by its buyer. */
public interface TicketEmailService {

  /**
   * Queues another ticket email to the contact of the order after checking that the caller owns a
   * paid order whose tickets are issued, and that the rate limit allows it.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code NOTIFICATION_ORDER_NOT_FOUND},
   *     {@code NOTIFICATION_ORDER_ACCESS_DENIED}, {@code NOTIFICATION_ORDER_NOT_PAID}, {@code
   *     NOTIFICATION_TICKETS_NOT_ISSUED}, {@code NOTIFICATION_TICKET_EMAIL_RATE_LIMITED} or {@code
   *     NOTIFICATION_BOOKING_UNAVAILABLE}
   */
  TicketEmailReceiptResponse requestResend(UUID accountId, UUID orderId);
}
