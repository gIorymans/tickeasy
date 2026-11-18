package com.tickeasy.booking.integration;

import static com.tickeasy.booking.support.ReservationFixtures.objectId;
import static com.tickeasy.booking.support.ReservationFixtures.uuid;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.service.impl.ReservationServiceImpl;
import com.tickeasy.booking.support.RedisContainerTestBase;
import com.tickeasy.booking.support.ReservationFixtures;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntFunction;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Sprint 2, Booking, integration test: "Nhiều request giữ cùng ghế hoặc tranh vé cuối cùng lúc trên
 * Redis thật: không bán vượt (NFR03)". ReservationServiceImpl, the Redis repositories and their Lua
 * scripts run for real against a Redis container; only the Catalog read model (session snapshot)
 * and the PostgreSQL ticket count are mocked, since they do not take part in the race. NFR03 asks
 * for no overselling with at least 1,000 concurrent booking requests, so each race fires 1,000
 * requests from 1,000 different accounts released by one start gate. Script:
 * docs/04-testing/scripts/s2-booking-reservation-concurrency-integration-case.md
 */
class ReservationConcurrencyRedisIT extends RedisContainerTestBase {

  private static final int REQUESTS = 1_000;
  private static final String SESSION_ID = uuid(0x401);
  private static final String SEAT_TYPE = uuid(0x301);
  private static final String GA_TYPE = uuid(0x302);
  private static final String SEAT_A1 = objectId(0x601);

  private final UUID eventId = UUID.randomUUID();
  private SessionInventoryRedisRepository inventory;
  private ReservationServiceImpl service;

  /** Outcome of one race: successful holds and error codes of the refused requests. */
  private record Race(
      List<ReservationResponse> held,
      Map<String, Integer> refusedByCode,
      List<Throwable> unexpected,
      int maxInFlight,
      long elapsedMillis) {}

  @BeforeEach
  void setUp() {
    inventory = new SessionInventoryRedisRepository(redis);
    ReservationRedisRepository reservations = new ReservationRedisRepository(redis);
    SessionBookingCache cache = mock(SessionBookingCache.class);
    when(cache.findSession(SESSION_ID))
        .thenReturn(
            Optional.of(
                ReservationFixtures.onSaleSession(
                    eventId,
                    SESSION_ID,
                    10,
                    ReservationFixtures.ticketType(SEAT_TYPE, SeatType.NUMBERED, 10),
                    ReservationFixtures.ticketType(GA_TYPE, SeatType.GA, 10))));
    when(cache.getSeats(SESSION_ID))
        .thenReturn(
            ReservationFixtures.seats(
                SESSION_ID, ReservationFixtures.looseSeat(SEAT_A1, SEAT_TYPE)));
    OrderItemRepository orderItems = mock(OrderItemRepository.class);
    when(orderItems.sumTicketQuantity(any(), eq(eventId), anyCollection(), any())).thenReturn(0L);
    service =
        ReservationFixtures.service(
            cache, inventory, reservations, orderItems, ReservationFixtures.defaultProperties());
  }

  private void stock(long gaTickets, List<String> seatIds) {
    inventory.initOrAdjustGaInventory(SESSION_ID, GA_TYPE, gaTickets, 0);
    inventory.addAvailableSeats(SESSION_ID, seatIds);
    inventory.initOrAdjustTotalInventory(SESSION_ID, gaTickets + seatIds.size(), 0);
  }

  private long gaLeft() {
    return Long.parseLong(
        redis
            .opsForValue()
            .get(SessionInventoryRedisRepository.gaInventoryKey(SESSION_ID, GA_TYPE)));
  }

  private long totalLeft() {
    return Long.parseLong(
        redis.opsForValue().get(SessionInventoryRedisRepository.totalInventoryKey(SESSION_ID)));
  }

  private int storedReservations() {
    Set<String> keys = redis.keys("reservation:*");
    return keys == null ? 0 : keys.size();
  }

  /**
   * Fires all requests at once from one platform thread each (one account per request) behind a
   * start gate, and collects what happened.
   */
  private Race race(IntFunction<CreateReservationRequest> requestOf) throws Exception {
    CountDownLatch ready = new CountDownLatch(REQUESTS);
    CountDownLatch start = new CountDownLatch(1);
    AtomicInteger inFlight = new AtomicInteger();
    AtomicInteger maxInFlight = new AtomicInteger();
    List<ReservationResponse> held = java.util.Collections.synchronizedList(new ArrayList<>());
    Map<String, Integer> refused = new ConcurrentHashMap<>();
    List<Throwable> unexpected = java.util.Collections.synchronizedList(new ArrayList<>());

    long elapsed;
    try (ExecutorService pool = Executors.newFixedThreadPool(REQUESTS)) {
      List<Future<?>> futures = new ArrayList<>();
      for (int i = 0; i < REQUESTS; i++) {
        CreateReservationRequest request = requestOf.apply(i);
        UUID account = UUID.randomUUID();
        futures.add(
            pool.submit(
                () -> {
                  ready.countDown();
                  start.await();
                  maxInFlight.accumulateAndGet(inFlight.incrementAndGet(), Math::max);
                  try {
                    held.add(service.create(account, request));
                  } catch (BusinessException refusal) {
                    refused.merge(refusal.getErrorCode().getCode(), 1, Integer::sum);
                  } catch (Throwable other) {
                    unexpected.add(other);
                  } finally {
                    inFlight.decrementAndGet();
                  }
                  return null;
                }));
      }
      assertThat(ready.await(30, TimeUnit.SECONDS)).as("all requests ready").isTrue();
      long begin = System.nanoTime();
      start.countDown();
      for (Future<?> future : futures) {
        future.get(60, TimeUnit.SECONDS);
      }
      elapsed = Duration.ofNanos(System.nanoTime() - begin).toMillis();
    }
    return new Race(held, refused, unexpected, maxInFlight.get(), elapsed);
  }

  private static void report(String name, Race race, String stock) {
    System.out.printf(
        "[NFR03] %s: requests=%d held=%d refused=%s unexpected=%d maxInFlight=%d elapsedMs=%d %s%n",
        name,
        REQUESTS,
        race.held().size(),
        race.refusedByCode(),
        race.unexpected().size(),
        race.maxInFlight(),
        race.elapsedMillis(),
        stock);
  }

  @Test
  @DisplayName(
      "C1: 1.000 request đồng thời giữ cùng một ghế: đúng 1 thành công, 999 SEAT_UNAVAILABLE")
  void sameSeatIsHeldOnce() throws Exception {
    stock(0, List.of(SEAT_A1));

    Race race = race(i -> new CreateReservationRequest(SESSION_ID, List.of(SEAT_A1), List.of()));
    report("same-seat", race, "totalLeft=" + totalLeft());

    assertThat(race.unexpected()).isEmpty();
    assertThat(race.held()).hasSize(1);
    assertThat(race.refusedByCode()).containsExactly(Map.entry("BOOKING_SEAT_UNAVAILABLE", 999));
    assertThat(
            redis
                .opsForValue()
                .get(SessionInventoryRedisRepository.seatLockKey(SESSION_ID, SEAT_A1)))
        .isEqualTo(race.held().get(0).reservationId().toString());
    assertThat(totalLeft()).isZero();
    assertThat(storedReservations()).isEqualTo(1);
  }

  @Test
  @DisplayName("C2: 1.000 request đồng thời tranh 1 vé đứng cuối: đúng 1 thành công, tồn kho về 0")
  void lastGaTicketIsSoldOnce() throws Exception {
    stock(1, List.of());

    Race race =
        race(
            i ->
                new CreateReservationRequest(
                    SESSION_ID,
                    List.of(),
                    List.of(new CreateReservationRequest.GaItem(GA_TYPE, 1))));
    report("last-ga-ticket", race, "gaLeft=" + gaLeft() + " totalLeft=" + totalLeft());

    assertThat(race.unexpected()).isEmpty();
    assertThat(race.held()).hasSize(1);
    assertThat(race.refusedByCode()).containsExactly(Map.entry("BOOKING_TICKETS_SOLD_OUT", 999));
    assertThat(gaLeft()).isZero();
    assertThat(totalLeft()).isZero();
    assertThat(storedReservations()).isEqualTo(1);
  }

  @Test
  @DisplayName(
      "C3: 1.000 request đồng thời số lượng 1-4 tranh 50 vé đứng: tổng giữ ≤ 50, kho khớp, không âm")
  void gaStockIsNeverOversold() throws Exception {
    long initial = 50;
    stock(initial, List.of());
    Random random = new Random(20261112L);
    int[] quantities = new int[REQUESTS];
    for (int i = 0; i < REQUESTS; i++) {
      quantities[i] = 1 + random.nextInt(4);
    }

    Race race =
        race(
            i ->
                new CreateReservationRequest(
                    SESSION_ID,
                    List.of(),
                    List.of(new CreateReservationRequest.GaItem(GA_TYPE, quantities[i]))));
    int heldTickets = race.held().stream().mapToInt(ReservationResponse::totalQuantity).sum();
    report(
        "ga-stock-50",
        race,
        "heldTickets=" + heldTickets + " gaLeft=" + gaLeft() + " totalLeft=" + totalLeft());

    assertThat(race.unexpected()).isEmpty();
    assertThat(heldTickets).isLessThanOrEqualTo((int) initial);
    assertThat(gaLeft()).isGreaterThanOrEqualTo(0).isEqualTo(initial - heldTickets);
    assertThat(totalLeft()).isEqualTo(initial - heldTickets);
    assertThat(race.refusedByCode().keySet()).containsOnly("BOOKING_TICKETS_SOLD_OUT");
    assertThat(race.held().size() + race.refusedByCode().get("BOOKING_TICKETS_SOLD_OUT"))
        .isEqualTo(REQUESTS);
    assertThat(storedReservations()).isEqualTo(race.held().size());
  }
}
