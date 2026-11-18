package com.tickeasy.booking.worker;

import com.tickeasy.booking.config.OrderProperties;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.service.OrderPaymentService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Gives stock back when holds end (ticket-reservation-flow.md 1.5, 2.5).
 *
 * <ul>
 *   <li>Reservations in {@code reservation_expiry} whose hold ended: a held one is released (seat
 *       locks expire on their own, GA stock and voucher uses need the release), an ordered one
 *       without a committed order is released too.
 *   <li>{@code PENDING_PAYMENT} orders whose payment time plus grace ended: cancelled only after
 *       Payment confirms no transaction is pending or paid; otherwise their hold is extended.
 * </ul>
 *
 * Every step is idempotent and guarded by Redis scripts or a row lock, so several Booking instances
 * may run the worker at once.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BookingExpiryWorker {

  private final ReservationRedisRepository reservationRepository;
  private final OrderRepository orderRepository;
  private final OrderPaymentService orderPaymentService;
  private final PaymentSessionAdapter paymentSessionAdapter;
  private final OrderProperties properties;

  @Scheduled(
      initialDelayString = "${tickeasy.booking.order.expiry-worker-delay:15s}",
      fixedDelayString = "${tickeasy.booking.order.expiry-worker-delay:15s}")
  public void run() {
    releaseExpiredReservations();
    expireUnpaidOrders();
  }

  private void releaseExpiredReservations() {
    List<UUID> reservationIds;
    try {
      reservationIds =
          reservationRepository.findExpiredIds(Instant.now(), properties.getExpiryBatchSize());
    } catch (RuntimeException ex) {
      log.error("Could not read expired reservations; retrying on the next run", ex);
      return;
    }
    for (UUID reservationId : reservationIds) {
      try {
        orderPaymentService.releaseExpiredReservation(reservationId);
      } catch (RuntimeException ex) {
        log.error("Could not release expired reservation {}", reservationId, ex);
      }
    }
  }

  private void expireUnpaidOrders() {
    Instant expiredBefore = Instant.now().minus(properties.getPaymentGrace());
    List<UUID> orderIds;
    try {
      orderIds =
          orderRepository.findIdsByStatusAndExpiresAtBefore(
              Order.Status.PENDING_PAYMENT,
              expiredBefore,
              PageRequest.of(0, properties.getExpiryBatchSize()));
    } catch (RuntimeException ex) {
      log.error("Could not read expired orders; retrying on the next run", ex);
      return;
    }
    for (UUID orderId : orderIds) {
      try {
        // Asked outside the transaction; a race with a payment result is settled by the row lock.
        OrderPaymentStatus paymentStatus = paymentSessionAdapter.getOrderPaymentStatus(orderId);
        orderPaymentService.expireOrder(orderId, paymentStatus);
      } catch (RuntimeException ex) {
        log.error("Could not expire order {}; retrying on the next run", orderId, ex);
      }
    }
  }
}
