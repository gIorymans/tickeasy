package com.tickeasy.booking.service.impl;

import static com.tickeasy.booking.support.ReservationFixtures.OBJECT_MAPPER;
import static com.tickeasy.booking.support.ReservationFixtures.uuid;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.value.GroupDiscountSnapshot;
import com.tickeasy.booking.model.value.PriceTierSnapshot;
import com.tickeasy.booking.model.value.ReservationSnapshot;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.StoredReservation;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.repository.VoucherUsageRepository;
import com.tickeasy.booking.support.ReservationFixtures;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.enums.VoucherStatus;
import java.lang.reflect.RecordComponent;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Sprint 2, Booking, unit test: "Tính tiền checkout: giá ưu đãi, giảm nhóm, voucher, phí, giá trị
 * biên". Totals of {@link CheckoutServiceImpl#getCheckout}: Redis, the Catalog read model and
 * PostgreSQL repositories are mocked. Buyers pay only the ticket price (pricing-fee-business 2.1),
 * so the expected fee is 0 and the checkout has no fee line. Data follows the example of
 * docs/09-apis/requests/booking/06-get-reservation-checkout-request.md. Script:
 * docs/04-testing/scripts/s2-booking-checkout-pricing-unit-case.md
 */
class CheckoutServicePricingTest {

  private static final String SESSION_ID = uuid(0x401);
  private static final String VIP = uuid(0x301);
  private static final String GA = uuid(0x302);
  private static final String BALCONY = uuid(0x303);
  private static final String FREE = uuid(0x304);

  private final UUID eventId = UUID.randomUUID();
  private final UUID accountId = UUID.randomUUID();
  private final UUID reservationId = UUID.randomUUID();

  private ReservationRedisRepository reservations;
  private SessionBookingCache cache;
  private OrderItemRepository orderItems;
  private VoucherRepository vouchers;
  private CheckoutServiceImpl service;

  @BeforeEach
  void setUp() {
    reservations = mock(ReservationRedisRepository.class);
    cache = mock(SessionBookingCache.class);
    orderItems = mock(OrderItemRepository.class);
    vouchers = mock(VoucherRepository.class);
    service =
        new CheckoutServiceImpl(
            reservations,
            cache,
            mock(CatalogEventRepository.class),
            orderItems,
            vouchers,
            mock(VoucherUsageRepository.class),
            OBJECT_MAPPER);

    Instant now = Instant.now();
    SessionBookingSnapshot.TicketType vip =
        ticketType(
            VIP,
            SeatType.NUMBERED,
            1_000_000,
            List.of(),
            List.of(
                new GroupDiscountSnapshot("g-vip", 2, DiscountType.FIXED_AMOUNT, null, 100_000L)));
    SessionBookingSnapshot.TicketType ga =
        ticketType(
            GA,
            SeatType.GA,
            500_000,
            List.of(
                new PriceTierSnapshot(
                    "t-time",
                    PriceTierType.TIME,
                    400_000,
                    null,
                    now.plus(Duration.ofDays(30)),
                    null),
                new PriceTierSnapshot("t-qty", PriceTierType.QUANTITY, 300_000, null, null, 2)),
            List.of(new GroupDiscountSnapshot("g-ga", 3, DiscountType.PERCENTAGE, 1_000, null)));
    SessionBookingSnapshot.TicketType balcony =
        ticketType(BALCONY, SeatType.GA, 200_000, List.of(), List.of());
    SessionBookingSnapshot.TicketType free = ticketType(FREE, SeatType.GA, 0, List.of(), List.of());
    when(cache.findSession(SESSION_ID))
        .thenReturn(
            Optional.of(
                ReservationFixtures.onSaleSession(
                    eventId, SESSION_ID, 10, vip, ga, balcony, free)));
    // One GA ticket already sold in the session, so the quantity tier has one ticket left.
    when(orderItems.sumSessionTicketTypeQuantity(
            eq(UUID.fromString(SESSION_ID)), eq(UUID.fromString(GA)), anyCollection(), any()))
        .thenReturn(1L);
  }

  private static SessionBookingSnapshot.TicketType ticketType(
      String id,
      SeatType seatType,
      long price,
      List<PriceTierSnapshot> tiers,
      List<GroupDiscountSnapshot> groups) {
    Instant now = Instant.now();
    return new SessionBookingSnapshot.TicketType(
        id,
        "Hạng " + id,
        "Class " + id,
        seatType,
        price,
        4,
        now.minus(Duration.ofHours(1)),
        now.plus(Duration.ofDays(1)),
        new ArrayList<>(),
        new ArrayList<>(tiers),
        new ArrayList<>(groups));
  }

  private static ReservationResponse.Seat seat(String seatId) {
    return new ReservationResponse.Seat(
        seatId, seatId, "A", null, "zone-a", VIP, new LocalizedText("VIP", "VIP"), 1_000_000);
  }

  private static ReservationResponse.GaItem ga(String typeId, int quantity, long listPrice) {
    return new ReservationResponse.GaItem(
        typeId, new LocalizedText("Hạng", "Class"), quantity, listPrice);
  }

  /** Stores the reservation as the Redis hash returns it. */
  private void held(
      List<ReservationResponse.Seat> seats,
      List<ReservationResponse.GaItem> gaItems,
      Voucher voucher)
      throws Exception {
    Instant now = Instant.now();
    int total =
        seats.size() + gaItems.stream().mapToInt(ReservationResponse.GaItem::quantity).sum();
    String snapshot =
        OBJECT_MAPPER.writeValueAsString(
            new ReservationSnapshot(now, "VND", total, seats, gaItems));
    StoredReservation stored =
        new StoredReservation(
            reservationId,
            ReservationStatus.HELD,
            accountId,
            eventId,
            SESSION_ID,
            total,
            now.plus(Duration.ofMinutes(10)),
            snapshot,
            voucher == null ? null : voucher.getId(),
            voucher == null ? null : voucher.getCode(),
            null);
    when(reservations.find(reservationId)).thenReturn(Optional.of(stored));
    if (voucher != null) {
      when(vouchers.findById(voucher.getId())).thenReturn(Optional.of(voucher));
    }
  }

  /** The reservation of the API example: A1, A2 (VIP), 3 GA and 1 balcony ticket. */
  private void exampleReservation(Voucher voucher) throws Exception {
    held(
        List.of(seat("A1"), seat("A2")),
        List.of(ga(GA, 3, 500_000), ga(BALCONY, 1, 200_000)),
        voucher);
  }

  private Voucher voucher(Voucher.DiscountType type, long value, Long cap, VoucherStatus status) {
    Voucher voucher =
        Voucher.builder()
            .eventId(eventId)
            .code("CKTEST")
            .sponsorType(Voucher.SponsorType.ORGANIZER)
            .discountType(type)
            .discountValue(value)
            .maxDiscountAmount(cap)
            .maxUsage(100)
            .status(status)
            .validFrom(Instant.now().minus(Duration.ofDays(1)))
            .validUntil(Instant.now().plus(Duration.ofDays(30)))
            .build();
    voucher.setId(UUID.randomUUID());
    return voucher;
  }

  private static void assertTotalHasNoFee(CheckoutResponse checkout) {
    assertThat(checkout.totalAmount())
        .as("total = subtotal - group discount - voucher, no fee added")
        .isEqualTo(
            checkout.subtotalAmount()
                - checkout.groupDiscountAmount()
                - checkout.voucherDiscountAmount());
  }

  @Test
  @DisplayName(
      "S1: ví dụ API: tạm tính 3.300.000, giảm nhóm 210.000, tổng 3.090.000; người mua không trả phí")
  void exampleTotalsWithoutVoucher() throws Exception {
    exampleReservation(null);

    CheckoutResponse checkout = service.getCheckout(accountId, reservationId);

    assertThat(checkout.lines())
        .extracting(
            CheckoutResponse.Line::ticketTypeId,
            CheckoutResponse.Line::subtotalAmount,
            CheckoutResponse.Line::groupDiscountAmount)
        .containsExactly(
            org.assertj.core.groups.Tuple.tuple(VIP, 2_000_000L, 100_000L),
            org.assertj.core.groups.Tuple.tuple(GA, 1_100_000L, 110_000L),
            org.assertj.core.groups.Tuple.tuple(BALCONY, 200_000L, 0L));
    assertThat(checkout.lines().get(1).tickets())
        .extracting(CheckoutResponse.Ticket::salePrice)
        .containsExactly(300_000L, 400_000L, 400_000L);
    assertThat(checkout.subtotalAmount()).isEqualTo(3_300_000);
    assertThat(checkout.groupDiscountAmount()).isEqualTo(210_000);
    assertThat(checkout.voucherDiscountAmount()).isZero();
    assertThat(checkout.voucher()).isNull();
    assertThat(checkout.totalAmount()).isEqualTo(3_090_000);
    assertTotalHasNoFee(checkout);

    // Sold count read only for the ticket type with a quantity tier.
    verify(orderItems)
        .sumSessionTicketTypeQuantity(
            eq(UUID.fromString(SESSION_ID)), eq(UUID.fromString(GA)), anyCollection(), any());
    verify(orderItems, never())
        .sumSessionTicketTypeQuantity(any(), eq(UUID.fromString(VIP)), anyCollection(), any());
    verify(orderItems, never())
        .sumSessionTicketTypeQuantity(any(), eq(UUID.fromString(BALCONY)), anyCollection(), any());
  }

  @Test
  @DisplayName("S2: checkout không có trường phí nào cho người mua (phí nền tảng/cổng do BTC chịu)")
  void checkoutHasNoBuyerFeeField() {
    List<String> fields =
        Arrays.stream(CheckoutResponse.class.getRecordComponents())
            .map(RecordComponent::getName)
            .map(name -> name.toLowerCase(Locale.ROOT))
            .toList();
    assertThat(fields).noneMatch(name -> name.contains("fee"));
    List<String> lineFields =
        Arrays.stream(CheckoutResponse.Line.class.getRecordComponents())
            .map(RecordComponent::getName)
            .map(name -> name.toLowerCase(Locale.ROOT))
            .toList();
    assertThat(lineFields).noneMatch(name -> name.contains("fee"));
  }

  @Test
  @DisplayName("S3: voucher 10% trần 150.000 đang giữ: giảm 150.000, tổng 2.940.000")
  void heldPercentageVoucherHitsCap() throws Exception {
    Voucher voucher = voucher(Voucher.DiscountType.PERCENTAGE, 10, 150_000L, VoucherStatus.ACTIVE);
    exampleReservation(voucher);

    CheckoutResponse checkout = service.getCheckout(accountId, reservationId);

    assertThat(checkout.voucher().applicable()).isTrue();
    assertThat(checkout.voucher().unavailableCode()).isNull();
    assertThat(checkout.voucher().discountAmount()).isEqualTo(150_000);
    assertThat(checkout.voucherDiscountAmount()).isEqualTo(150_000);
    assertThat(checkout.totalAmount()).isEqualTo(2_940_000);
    assertTotalHasNoFee(checkout);
  }

  @Test
  @DisplayName("S4: voucher đang giữ nhưng đã tạm dừng: không giảm, tổng giữ 3.090.000")
  void pausedHeldVoucherGivesNoDiscount() throws Exception {
    Voucher voucher =
        voucher(Voucher.DiscountType.FIXED_AMOUNT, 50_000, null, VoucherStatus.PAUSED);
    exampleReservation(voucher);

    CheckoutResponse checkout = service.getCheckout(accountId, reservationId);

    assertThat(checkout.voucher().applicable()).isFalse();
    assertThat(checkout.voucher().unavailableCode()).isEqualTo("BOOKING_VOUCHER_PAUSED");
    assertThat(checkout.voucherDiscountAmount()).isZero();
    assertThat(checkout.totalAmount()).isEqualTo(3_090_000);
  }

  @Test
  @DisplayName(
      "S5: biên tổng 0: voucher cố định lớn hơn tổng thì tổng = 0 không âm; đơn chỉ vé 0đ thì tổng 0,"
          + " voucher FREE_ORDER")
  void totalNeverNegative() throws Exception {
    Voucher big =
        voucher(Voucher.DiscountType.FIXED_AMOUNT, 10_000_000, null, VoucherStatus.ACTIVE);
    held(List.of(), List.of(ga(BALCONY, 1, 200_000)), big);

    CheckoutResponse capped = service.getCheckout(accountId, reservationId);
    assertThat(capped.subtotalAmount()).isEqualTo(200_000);
    assertThat(capped.voucherDiscountAmount()).isEqualTo(200_000);
    assertThat(capped.totalAmount()).isZero();
    assertTotalHasNoFee(capped);

    Voucher fixed = voucher(Voucher.DiscountType.FIXED_AMOUNT, 50_000, null, VoucherStatus.ACTIVE);
    held(List.of(), List.of(ga(FREE, 2, 0)), fixed);

    CheckoutResponse free = service.getCheckout(accountId, reservationId);
    assertThat(free.subtotalAmount()).isZero();
    assertThat(free.voucher().applicable()).isFalse();
    assertThat(free.voucher().unavailableCode()).isEqualTo("BOOKING_VOUCHER_FREE_ORDER");
    assertThat(free.voucherDiscountAmount()).isZero();
    assertThat(free.totalAmount()).isZero();
  }
}
