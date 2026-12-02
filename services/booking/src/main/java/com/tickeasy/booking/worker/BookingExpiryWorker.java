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
 * may run the worker at once. Each instance claims its own batches (a lease in Redis), so adding
 * instances adds throughput, and a run keeps claiming while batches come back full, so a backlog
 * drains at the speed of the work rather than one batch per {@code expiry-worker-delay}.
 *
 * <p>Past the first batch of each kind, a run stops when the connection pool is busy with requests
 * ({@link DatabasePoolPressure}). In the phase 7 load test (2026-12-02) the holds of earlier runs
 * expired during a later one, and about 60,000 order cancellations took the connections buyers
 * needed. The first batch always runs, so stock keeps coming back during a long sale.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BookingExpiryWorker {

  /** Unpaid orders read per claimed one, so instances find unclaimed orders past the others'. */
  private static final int ORDER_CANDIDATES_PER_CLAIM = 4;

  private final ReservationRedisRepository reservationRepository;
  private final OrderRepository orderRepository;
  private final OrderPaymentService orderPaymentService;
  private final PaymentSessionAdapter paymentSessionAdapter;
  private final OrderProperties properties;
  private final DatabasePoolPressure poolPressure;

  @Scheduled(
      initialDelayString = "${tickeasy.booking.order.expiry-worker-delay:15s}",
      fixedDelayString = "${tickeasy.booking.order.expiry-worker-delay:15s}")
  public void run() {
    int batchSize = properties.getExpiryBatchSize();
    Instant deadline = Instant.now().plus(properties.getExpiryRunBudget());
    int claimed = releaseExpiredReservations();
    while (claimed >= batchSize && mayContinue(deadline)) {
      claimed = releaseExpiredReservations();
    }
    claimed = expireUnpaidOrders();
    while (claimed >= batchSize && mayContinue(deadline)) {
      claimed = expireUnpaidOrders();
    }
  }

  /** Another full batch is worth claiming while the run has time and buyers are not waiting. */
  private boolean mayContinue(Instant deadline) {
    if (!Instant.now().isBefore(deadline)) {
      return false;
    }
    if (poolPressure.isBusy()) {
      log.debug("Connection pool busy; leaving the rest of the expiry backlog to the next run");
      return false;
    }
    return true;
  }

  /**
   * @return number of reservations claimed
   */
  int releaseExpiredReservations() {
    List<UUID> reservationIds;
    try {
      reservationIds =
          reservationRepository.claimExpiredIds(
              Instant.now(), properties.getExpiryBatchSize(), properties.getExpiryClaimLease());
    } catch (RuntimeException ex) {
      log.error("Could not read expired reservations; retrying on the next run", ex);
      return 0;
    }
    for (UUID reservationId : reservationIds) {
      try {
        orderPaymentService.releaseExpiredReservation(reservationId);
      } catch (RuntimeException ex) {
        log.error("Could not release expired reservation {}", reservationId, ex);
      }
    }
    return reservationIds.size();
  }

  /**
   * @return number of orders claimed
   */
  int expireUnpaidOrders() {
    int batchSize = properties.getExpiryBatchSize();
    Instant expiredBefore = Instant.now().minus(properties.getPaymentGrace());
    List<UUID> orderIds;
    try {
      orderIds =
          orderRepository.findIdsByStatusAndExpiresAtBefore(
              Order.Status.PENDING_PAYMENT,
              expiredBefore,
              PageRequest.of(0, batchSize * ORDER_CANDIDATES_PER_CLAIM));
    } catch (RuntimeException ex) {
      log.error("Could not read expired orders; retrying on the next run", ex);
      return 0;
    }
    int claimed = 0;
    for (UUID orderId : orderIds) {
      if (claimed >= batchSize) {
        break;
      }
      try {
        // Claimed one by one right before the work, so the lease covers only this order.
        if (!reservationRepository.claimOrderExpiry(orderId, properties.getExpiryClaimLease())) {
          continue;
        }
        claimed++;
        // Asked outside the transaction; a race with a payment result is settled by the row lock.
        OrderPaymentStatus paymentStatus = paymentSessionAdapter.getOrderPaymentStatus(orderId);
        orderPaymentService.expireOrder(orderId, paymentStatus);
      } catch (RuntimeException ex) {
        log.error("Could not expire order {}; retrying on the next run", orderId, ex);
      }
    }
    return claimed;
  }
}
