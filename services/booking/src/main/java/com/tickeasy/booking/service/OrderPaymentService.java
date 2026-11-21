package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentFailedPayload;
import com.tickeasy.booking.model.dto.payment.PaymentSucceededPayload;
import com.tickeasy.common.event.EventEnvelope;
import java.util.UUID;

/**
 * Moves orders on payment results and on expiry (ticket-reservation-flow.md 1.4 to 1.6). Every
 * method is idempotent: a repeated event or worker run changes nothing more.
 */
public interface OrderPaymentService {

  /**
   * Pays a {@code PENDING_PAYMENT} order: seats become SOLD, the voucher use is counted and
   * ORDER_PAID is queued. For a {@code CANCELLED} order the stock is taken back when still free,
   * otherwise ORDER_AUTO_REFUND_REQUESTED is queued.
   */
  void handlePaymentSucceeded(PaymentSucceededPayload payment, EventEnvelope envelope);

  /**
   * Cancels the {@code PENDING_PAYMENT} order of a failed transaction and gives its stock back,
   * unless Payment still has a pending or successful transaction for the order.
   *
   * @param paymentStatus state of every transaction of the order, read from Payment
   */
  void handlePaymentFailed(
      PaymentFailedPayload payment, EventEnvelope envelope, OrderPaymentStatus paymentStatus);

  /**
   * Cancels a {@code PENDING_PAYMENT} order whose payment time and grace have ended, once Payment
   * confirms nothing is pending or paid; otherwise keeps its hold a little longer.
   */
  void expireOrder(UUID orderId, OrderPaymentStatus paymentStatus);

  /**
   * Gives back the stock of a reservation whose hold ended: a hold never ordered, or an ordered
   * hold whose order was never committed.
   */
  void releaseExpiredReservation(UUID reservationId);
}
