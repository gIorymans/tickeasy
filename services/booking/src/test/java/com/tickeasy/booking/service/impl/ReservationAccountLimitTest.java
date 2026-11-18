package com.tickeasy.booking.service.impl;

import static com.tickeasy.booking.support.ReservationFixtures.objectId;
import static com.tickeasy.booking.support.ReservationFixtures.uuid;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.HoldOutcome;
import com.tickeasy.booking.repository.ReservationRedisRepository.HoldResult;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.service.support.SaleRules;
import com.tickeasy.booking.support.ReservationFixtures;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * Sprint 2, Booking, unit test: "Hạn mức vé mỗi tài khoản tính cả vé PAID, PENDING_PAYMENT và HELD"
 * (ticket-reservation-flow.md 2.3). Redis, PostgreSQL and the Catalog read model are mocked; only
 * the limit rule of ReservationServiceImpl.create is under test. Script:
 * docs/04-testing/scripts/s2-booking-account-limit-unit-case.md
 */
@ExtendWith(MockitoExtension.class)
class ReservationAccountLimitTest {

  private static final int LIMIT = 4;
  private static final String SESSION_ID = uuid(0x401);
  private static final String SEAT_TYPE = uuid(0x301);
  private static final String GA_TYPE = uuid(0x302);
  private static final String SEAT_A1 = objectId(0x601);

  @Mock private SessionBookingCache cache;
  @Mock private SessionInventoryRedisRepository inventory;
  @Mock private ReservationRedisRepository reservations;
  @Mock private OrderItemRepository orderItems;

  private final UUID eventId = UUID.randomUUID();
  private final UUID buyer = UUID.randomUUID();
  private ReservationServiceImpl service;

  @BeforeEach
  void setUp() {
    service =
        ReservationFixtures.service(
            cache, inventory, reservations, orderItems, ReservationFixtures.defaultProperties());
    when(cache.findSession(SESSION_ID))
        .thenReturn(
            Optional.of(
                ReservationFixtures.onSaleSession(
                    eventId,
                    SESSION_ID,
                    LIMIT,
                    ReservationFixtures.ticketType(SEAT_TYPE, SeatType.NUMBERED, 10),
                    ReservationFixtures.ticketType(GA_TYPE, SeatType.GA, 10))));
  }

  private void noActiveHold() {
    when(reservations.findActiveReservationId(eventId, buyer)).thenReturn(Optional.empty());
  }

  private void paidAndPending(long tickets) {
    when(orderItems.sumTicketQuantity(eq(buyer), eq(eventId), anyCollection(), any()))
        .thenReturn(tickets);
  }

  private void holdSucceeds() {
    when(reservations.hold(
            any(),
            eq(buyer),
            eq(eventId),
            eq(SESSION_ID),
            anyList(),
            anyList(),
            any(),
            any(),
            any(),
            any(),
            anyString()))
        .thenReturn(new HoldResult(HoldOutcome.HELD, 0, 0, ""));
  }

  private CreateReservationRequest ga(int quantity) {
    return new CreateReservationRequest(
        SESSION_ID, List.of(), List.of(new CreateReservationRequest.GaItem(GA_TYPE, quantity)));
  }

  private void assertRefused(CreateReservationRequest request, ErrorCode code) {
    assertThatThrownBy(() -> service.create(buyer, request))
        .isInstanceOf(BusinessException.class)
        .extracting(e -> ((BusinessException) e).getErrorCode())
        .isEqualTo(code);
    verify(reservations, never())
        .hold(any(), any(), any(), any(), anyList(), anyList(), any(), any(), any(), any(), any());
  }

  @Test
  @DisplayName("H1: số vé đếm từ đơn đúng trạng thái PAID và PENDING_PAYMENT, bỏ dòng CANCELLED")
  void countsPaidAndPendingPaymentOrders() {
    assertThat(SaleRules.LIMITED_ORDER_STATUSES)
        .containsExactlyInAnyOrder(Order.Status.PAID, Order.Status.PENDING_PAYMENT);

    noActiveHold();
    paidAndPending(1);
    holdSucceeds();
    service.create(buyer, ga(1));

    @SuppressWarnings("unchecked")
    ArgumentCaptor<Collection<Order.Status>> statuses = ArgumentCaptor.forClass(Collection.class);
    verify(orderItems)
        .sumTicketQuantity(
            eq(buyer), eq(eventId), statuses.capture(), eq(OrderItem.Status.CANCELLED));
    assertThat(statuses.getValue())
        .containsExactlyInAnyOrder(Order.Status.PAID, Order.Status.PENDING_PAYMENT);
  }

  @Test
  @DisplayName("H2: PAID + PENDING_PAYMENT + vé giữ mới đúng bằng hạn mức thì được giữ chỗ")
  void allowsHoldUpToTheLimit() {
    noActiveHold();
    paidAndPending(2);
    holdSucceeds();

    ReservationResponse response = service.create(buyer, ga(2));

    assertThat(response.status()).isEqualTo(ReservationStatus.HELD);
    assertThat(response.totalQuantity()).isEqualTo(2);
  }

  @Test
  @DisplayName("H3: PAID + PENDING_PAYMENT + vé giữ mới vượt hạn mức 1 vé thì bị từ chối")
  void refusesOneTicketOverTheLimit() {
    noActiveHold();
    paidAndPending(3);

    assertRefused(ga(2), ErrorCode.BOOKING_TICKET_LIMIT_EXCEEDED);
  }

  @Test
  @DisplayName("H4: vé sắp giữ gồm cả ghế và vé đứng đều được cộng vào hạn mức")
  void countsSeatsAndGaOfTheNewHold() {
    when(cache.getSeats(SESSION_ID))
        .thenReturn(
            ReservationFixtures.seats(
                SESSION_ID, ReservationFixtures.looseSeat(SEAT_A1, SEAT_TYPE)));
    noActiveHold();
    paidAndPending(2);

    // 2 already bought + 1 seat + 2 GA = 5 > 4.
    assertRefused(
        new CreateReservationRequest(
            SESSION_ID, List.of(SEAT_A1), List.of(new CreateReservationRequest.GaItem(GA_TYPE, 2))),
        ErrorCode.BOOKING_TICKET_LIMIT_EXCEEDED);
  }

  @Test
  @DisplayName("H5: PAID + PENDING_PAYMENT = 2, đang HELD 2 vé, xin thêm 1 (tổng 5 > 4) bị từ chối")
  void heldTicketsCountAgainstTheLimit() {
    // The account's active hold of 2 tickets lives in Redis only.
    when(reservations.findActiveReservationId(eventId, buyer))
        .thenReturn(Optional.of(UUID.randomUUID()));
    // Lenient: the service may refuse on the active hold before reading PostgreSQL.
    lenient()
        .when(orderItems.sumTicketQuantity(eq(buyer), eq(eventId), anyCollection(), any()))
        .thenReturn(2L);

    assertThatThrownBy(() -> service.create(buyer, ga(1)))
        .isInstanceOf(BusinessException.class)
        .extracting(e -> ((BusinessException) e).getErrorCode())
        .isIn(
            ErrorCode.BOOKING_TICKET_LIMIT_EXCEEDED, ErrorCode.BOOKING_RESERVATION_ALREADY_ACTIVE);
    verify(reservations, never())
        .hold(any(), any(), any(), any(), anyList(), anyList(), any(), any(), any(), any(), any());
  }

  @Test
  @DisplayName("H6: phiên HELD xuất hiện giữa lúc kiểm tra và Lua (đua) vẫn bị script từ chối")
  void heldRaceIsRefusedByTheScript() {
    noActiveHold();
    paidAndPending(0);
    when(reservations.hold(
            any(),
            eq(buyer),
            eq(eventId),
            eq(SESSION_ID),
            anyList(),
            anyList(),
            any(),
            any(),
            any(),
            any(),
            anyString()))
        .thenReturn(
            new HoldResult(HoldOutcome.ACTIVE_RESERVATION, 0, 0, UUID.randomUUID().toString()));

    assertThatThrownBy(() -> service.create(buyer, ga(1)))
        .isInstanceOf(BusinessException.class)
        .extracting(e -> ((BusinessException) e).getErrorCode())
        .isEqualTo(ErrorCode.BOOKING_RESERVATION_ALREADY_ACTIVE);
  }
}
