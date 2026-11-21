package com.tickeasy.booking.repository;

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
import com.tickeasy.booking.repository.ReservationRedisRepository.GaQuantity;
import com.tickeasy.booking.repository.ReservationRedisRepository.HoldOutcome;
import com.tickeasy.booking.repository.ReservationRedisRepository.HoldResult;
import com.tickeasy.booking.service.impl.ReservationServiceImpl;
import com.tickeasy.booking.support.RedisContainerTestBase;
import com.tickeasy.booking.support.ReservationFixtures;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Sprint 2, Booking, unit test: "Lua script giữ chỗ: ghế đã giữ bị từ chối, tồn kho vé đứng không
 * âm, nhả chỗ gọi lặp không lỗi". The HOLD and RELEASE scripts run on a real Redis container (Lua
 * cannot run on a mock); no other dependency is involved. Script:
 * docs/04-testing/scripts/s2-booking-reservation-lua-unit-case.md
 */
class ReservationLuaScriptTest extends RedisContainerTestBase {

  private static final Duration HOLD_TTL = Duration.ofMinutes(10);
  private static final Duration RETENTION = Duration.ofHours(1);
  private static final String SESSION_ID = uuid(0x401);
  private static final String GA_TYPE = uuid(0x302);
  private static final String SEAT_TYPE = uuid(0x301);
  private static final String SEAT_A1 = objectId(0x601);
  private static final String SEAT_A2 = objectId(0x602);

  private SessionInventoryRedisRepository inventory;
  private ReservationRedisRepository reservations;
  private final UUID eventId = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    inventory = new SessionInventoryRedisRepository(redis);
    reservations = new ReservationRedisRepository(redis);
  }

  private void stock(long gaTickets, List<String> seatIds) {
    inventory.initOrAdjustGaInventory(SESSION_ID, GA_TYPE, gaTickets, 0);
    inventory.addAvailableSeats(SESSION_ID, seatIds);
    inventory.initOrAdjustTotalInventory(SESSION_ID, gaTickets + seatIds.size(), 0);
  }

  private HoldResult hold(UUID reservationId, UUID accountId, List<String> seats, int gaQuantity) {
    Instant now = Instant.now();
    List<GaQuantity> ga =
        gaQuantity == 0 ? List.of() : List.of(new GaQuantity(GA_TYPE, gaQuantity));
    return reservations.hold(
        reservationId,
        accountId,
        eventId,
        SESSION_ID,
        seats,
        ga,
        now,
        now.plus(HOLD_TTL),
        HOLD_TTL,
        RETENTION,
        "{}");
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

  private String seatLock(String seatId) {
    return redis.opsForValue().get(SessionInventoryRedisRepository.seatLockKey(SESSION_ID, seatId));
  }

  @Test
  @DisplayName("L1: ghế đã có người giữ bị từ chối SEAT_UNAVAILABLE, Redis không bị ghi dở")
  void heldSeatIsRefusedAndNothingIsWritten() {
    stock(10, List.of(SEAT_A1, SEAT_A2));
    UUID firstReservation = UUID.randomUUID();
    UUID firstBuyer = UUID.randomUUID();
    assertThat(hold(firstReservation, firstBuyer, List.of(SEAT_A1), 0).outcome())
        .isEqualTo(HoldOutcome.HELD);

    UUID secondReservation = UUID.randomUUID();
    UUID secondBuyer = UUID.randomUUID();
    HoldResult refused = hold(secondReservation, secondBuyer, List.of(SEAT_A2, SEAT_A1), 1);

    assertThat(refused.outcome()).isEqualTo(HoldOutcome.SEAT_UNAVAILABLE);
    assertThat(refused.itemIndex()).isEqualTo(1);
    assertThat(seatLock(SEAT_A1)).isEqualTo(firstReservation.toString());
    assertThat(seatLock(SEAT_A2)).as("ghế trống đi kèm không bị khóa dở").isNull();
    assertThat(gaLeft()).as("vé đứng đi kèm không bị trừ").isEqualTo(10);
    assertThat(totalLeft()).isEqualTo(11);
    assertThat(redis.hasKey(ReservationRedisRepository.reservationKey(secondReservation)))
        .isFalse();
    assertThat(redis.hasKey(ReservationRedisRepository.activeReservationKey(eventId, secondBuyer)))
        .isFalse();
    assertThat(redis.opsForZSet().zCard(ReservationRedisRepository.EXPIRY_INDEX_KEY)).isEqualTo(1);
  }

  @Test
  @DisplayName("L2: tồn kho vé đứng không âm ở biên còn 0 và khi yêu cầu vượt số còn lại")
  void gaStockNeverGoesNegative() {
    stock(3, List.of(SEAT_A1));

    HoldResult tooMany = hold(UUID.randomUUID(), UUID.randomUUID(), List.of(), 4);
    assertThat(tooMany.outcome()).isEqualTo(HoldOutcome.SOLD_OUT);
    assertThat(tooMany.remaining()).isEqualTo(3);
    assertThat(gaLeft()).isEqualTo(3);

    HoldResult exact = hold(UUID.randomUUID(), UUID.randomUUID(), List.of(), 3);
    assertThat(exact.outcome()).isEqualTo(HoldOutcome.HELD);
    assertThat(gaLeft()).isZero();
    assertThat(totalLeft()).isEqualTo(1);

    HoldResult afterZero = hold(UUID.randomUUID(), UUID.randomUUID(), List.of(), 1);
    assertThat(afterZero.outcome()).isEqualTo(HoldOutcome.SOLD_OUT);
    assertThat(afterZero.remaining()).isZero();
    assertThat(gaLeft()).isZero();

    // The seat check passes but GA is sold out: the seat must not stay locked.
    UUID mixed = UUID.randomUUID();
    HoldResult seatAndGa = hold(mixed, UUID.randomUUID(), List.of(SEAT_A1), 1);
    assertThat(seatAndGa.outcome()).isEqualTo(HoldOutcome.SOLD_OUT);
    assertThat(seatLock(SEAT_A1)).isNull();
    assertThat(gaLeft()).isZero();
    assertThat(totalLeft()).isEqualTo(1);
    assertThat(redis.hasKey(ReservationRedisRepository.reservationKey(mixed))).isFalse();
  }

  @Test
  @DisplayName("L3: nhả chỗ gọi lặp trả cùng trạng thái, chỉ hoàn kho một lần")
  void repeatedReleaseGivesStockBackOnce() {
    stock(5, List.of(SEAT_A1));
    UUID reservationId = UUID.randomUUID();
    UUID buyer = UUID.randomUUID();
    assertThat(hold(reservationId, buyer, List.of(SEAT_A1), 2).outcome())
        .isEqualTo(HoldOutcome.HELD);
    assertThat(gaLeft()).isEqualTo(3);
    assertThat(totalLeft()).isEqualTo(3);

    Optional<ReservationStatus> first =
        reservations.release(reservationId, buyer, Instant.now(), RETENTION);
    assertThat(first).contains(ReservationStatus.RELEASED);
    assertThat(gaLeft()).isEqualTo(5);
    assertThat(totalLeft()).isEqualTo(6);
    assertThat(seatLock(SEAT_A1)).isNull();
    assertThat(reservations.findActiveReservationId(eventId, buyer)).isEmpty();
    assertThat(
            redis
                .opsForZSet()
                .score(ReservationRedisRepository.EXPIRY_INDEX_KEY, reservationId.toString()))
        .isNull();

    // Another buyer takes the freed seat; repeating the first release must not touch it.
    UUID otherReservation = UUID.randomUUID();
    assertThat(hold(otherReservation, UUID.randomUUID(), List.of(SEAT_A1), 1).outcome())
        .isEqualTo(HoldOutcome.HELD);
    assertThat(gaLeft()).isEqualTo(4);
    assertThat(totalLeft()).isEqualTo(4);

    for (int i = 0; i < 2; i++) {
      Optional<ReservationStatus> again =
          reservations.release(reservationId, buyer, Instant.now(), RETENTION);
      assertThat(again).contains(ReservationStatus.RELEASED);
    }
    assertThat(gaLeft()).as("không hoàn kho lần hai").isEqualTo(4);
    assertThat(totalLeft()).isEqualTo(4);
    assertThat(seatLock(SEAT_A1)).isEqualTo(otherReservation.toString());
    assertThat(reservations.find(reservationId))
        .get()
        .extracting(ReservationRedisRepository.StoredReservation::status)
        .isEqualTo(ReservationStatus.RELEASED);
  }

  @Test
  @DisplayName("L4: DELETE giữ chỗ qua service gọi lặp không lỗi, trả RELEASED, kho không đổi")
  void repeatedReleaseThroughServiceDoesNotFail() {
    stock(5, List.of(SEAT_A1));
    SessionBookingCache cache = mock(SessionBookingCache.class);
    when(cache.findSession(SESSION_ID))
        .thenReturn(
            Optional.of(
                ReservationFixtures.onSaleSession(
                    eventId,
                    SESSION_ID,
                    4,
                    ReservationFixtures.ticketType(SEAT_TYPE, SeatType.NUMBERED, 10),
                    ReservationFixtures.ticketType(GA_TYPE, SeatType.GA, 10))));
    when(cache.getSeats(SESSION_ID))
        .thenReturn(
            ReservationFixtures.seats(
                SESSION_ID, ReservationFixtures.looseSeat(SEAT_A1, SEAT_TYPE)));
    OrderItemRepository orderItems = mock(OrderItemRepository.class);
    when(orderItems.sumTicketQuantity(any(), eq(eventId), anyCollection(), any())).thenReturn(0L);
    ReservationServiceImpl service =
        ReservationFixtures.service(
            cache, inventory, reservations, orderItems, ReservationFixtures.defaultProperties());

    UUID buyer = UUID.randomUUID();
    ReservationResponse held =
        service.create(
            buyer,
            new CreateReservationRequest(
                SESSION_ID,
                List.of(SEAT_A1),
                List.of(new CreateReservationRequest.GaItem(GA_TYPE, 2))));
    assertThat(held.status()).isEqualTo(ReservationStatus.HELD);
    assertThat(gaLeft()).isEqualTo(3);

    ReservationResponse first = service.release(buyer, held.reservationId());
    ReservationResponse second = service.release(buyer, held.reservationId());

    assertThat(first.status()).isEqualTo(ReservationStatus.RELEASED);
    assertThat(second.status()).isEqualTo(ReservationStatus.RELEASED);
    assertThat(gaLeft()).isEqualTo(5);
    assertThat(totalLeft()).isEqualTo(6);
    assertThat(seatLock(SEAT_A1)).isNull();
  }
}
