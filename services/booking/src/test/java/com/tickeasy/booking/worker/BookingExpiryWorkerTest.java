package com.tickeasy.booking.worker;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.config.OrderProperties;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.service.OrderPaymentService;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;

/** The expiry worker drains a backlog in one run and skips orders other instances claimed. */
class BookingExpiryWorkerTest {

  private final ReservationRedisRepository reservations = mock(ReservationRedisRepository.class);
  private final OrderRepository orders = mock(OrderRepository.class);
  private final OrderPaymentService orderPaymentService = mock(OrderPaymentService.class);
  private final PaymentSessionAdapter payments = mock(PaymentSessionAdapter.class);
  private final OrderProperties properties = new OrderProperties();
  private final DatabasePoolPressure poolPressure = mock(DatabasePoolPressure.class);
  private BookingExpiryWorker worker;

  @BeforeEach
  void setUp() {
    properties.setExpiryBatchSize(2);
    properties.setExpiryRunBudget(Duration.ofSeconds(30));
    worker =
        new BookingExpiryWorker(
            reservations, orders, orderPaymentService, payments, properties, poolPressure);
    when(orders.findIdsByStatusAndExpiresAtBefore(any(), any(), any())).thenReturn(List.of());
  }

  private static List<UUID> ids(int count) {
    return IntStream.range(0, count).mapToObj(i -> UUID.randomUUID()).toList();
  }

  @Test
  @DisplayName("Keeps claiming reservations while batches come back full")
  void drainsReservationBacklog() {
    when(reservations.claimExpiredIds(any(), anyInt(), any()))
        .thenReturn(ids(2), ids(2), ids(1), ids(2));

    worker.run();

    verify(reservations, times(3)).claimExpiredIds(any(), eq(2), eq(Duration.ofMinutes(1)));
    verify(orderPaymentService, times(5)).releaseExpiredReservation(any());
  }

  @Test
  @DisplayName("Reads several candidates per claim and works only on orders it claimed")
  void skipsOrdersClaimedElsewhere() {
    when(reservations.claimExpiredIds(any(), anyInt(), any())).thenReturn(List.of());
    List<UUID> candidates = ids(4);
    when(orders.findIdsByStatusAndExpiresAtBefore(
            eq(Order.Status.PENDING_PAYMENT), any(), any(Pageable.class)))
        .thenReturn(candidates, List.of());
    when(reservations.claimOrderExpiry(any(), any())).thenReturn(false, true, false, true);

    worker.run();

    verify(orders, times(2))
        .findIdsByStatusAndExpiresAtBefore(any(), any(), eq(Pageable.ofSize(8)));
    verify(orderPaymentService, never()).expireOrder(eq(candidates.get(0)), any());
    verify(orderPaymentService).expireOrder(eq(candidates.get(1)), any());
    verify(orderPaymentService, never()).expireOrder(eq(candidates.get(2)), any());
    verify(orderPaymentService).expireOrder(eq(candidates.get(3)), any());
  }

  @Test
  @DisplayName("Stops when the run budget is spent even if work remains")
  void respectsRunBudget() {
    properties.setExpiryRunBudget(Duration.ZERO);
    when(reservations.claimExpiredIds(any(), anyInt(), any())).thenReturn(ids(2));

    worker.run();

    verify(reservations, times(1)).claimExpiredIds(any(), anyInt(), any());
  }

  @Test
  @DisplayName("Yields to requests after the first batch when the connection pool is busy")
  void yieldsToBusyPool() {
    when(poolPressure.isBusy()).thenReturn(true);
    when(reservations.claimExpiredIds(any(), anyInt(), any())).thenReturn(ids(2));
    when(orders.findIdsByStatusAndExpiresAtBefore(any(), any(), any())).thenReturn(ids(8));
    when(reservations.claimOrderExpiry(any(), any())).thenReturn(true);

    worker.run();

    // One batch of each kind still runs, so stock keeps coming back under load.
    verify(reservations, times(1)).claimExpiredIds(any(), anyInt(), any());
    verify(orderPaymentService, times(2)).releaseExpiredReservation(any());
    verify(orders, times(1)).findIdsByStatusAndExpiresAtBefore(any(), any(), any());
    verify(orderPaymentService, times(2)).expireOrder(any(), any());
  }

  @Test
  @DisplayName("Keeps draining once the connection pool frees up")
  void resumesWhenPoolFreesUp() {
    when(poolPressure.isBusy()).thenReturn(false);
    when(reservations.claimExpiredIds(any(), anyInt(), any())).thenReturn(ids(2), ids(2), ids(0));

    worker.run();

    verify(reservations, times(3)).claimExpiredIds(any(), anyInt(), any());
  }
}
