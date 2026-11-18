package com.tickeasy.booking.service.support;

import static com.tickeasy.booking.support.ReservationFixtures.uuid;
import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.value.GroupDiscountSnapshot;
import com.tickeasy.booking.model.value.PriceTierSnapshot;
import com.tickeasy.booking.model.value.ReservationSnapshot;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/**
 * Sprint 2, Booking, unit test: "Tính tiền checkout: giá ưu đãi, giảm nhóm, voucher, phí, giá trị
 * biên". Pure logic of {@link CheckoutPricing}, no dependency to mock. Fees are covered by {@code
 * CheckoutServicePricingTest}: buyers pay no fee (pricing-fee-business 2.1). Script:
 * docs/04-testing/scripts/s2-booking-checkout-pricing-unit-case.md
 */
class CheckoutPricingTest {

  private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");
  private static final String VIP = uuid(0x301);
  private static final String GA = uuid(0x302);
  private static final String BALCONY = uuid(0x303);

  // ---- builders ---------------------------------------------------------------------------

  private static ReservationResponse.Seat seat(String seatId, String typeId, long listPrice) {
    return new ReservationResponse.Seat(
        seatId,
        seatId,
        null,
        null,
        "zone-a",
        typeId,
        new LocalizedText("Hạng", "Class"),
        listPrice);
  }

  private static ReservationResponse.GaItem ga(String typeId, int quantity, long listPrice) {
    return new ReservationResponse.GaItem(
        typeId, new LocalizedText("Vé đứng", "GA"), quantity, listPrice);
  }

  private static ReservationSnapshot reservation(
      List<ReservationResponse.Seat> seats, List<ReservationResponse.GaItem> gaItems) {
    int total =
        seats.size() + gaItems.stream().mapToInt(ReservationResponse.GaItem::quantity).sum();
    return new ReservationSnapshot(NOW, "VND", total, seats, gaItems);
  }

  private static ReservationSnapshot gaOnly(String typeId, int quantity, long listPrice) {
    return reservation(List.of(), List.of(ga(typeId, quantity, listPrice)));
  }

  private static SessionBookingSnapshot.TicketType type(
      String id,
      SeatType seatType,
      long price,
      List<PriceTierSnapshot> tiers,
      List<GroupDiscountSnapshot> groups) {
    return new SessionBookingSnapshot.TicketType(
        id,
        "Hạng " + id,
        "Class " + id,
        seatType,
        price,
        10,
        NOW.minus(Duration.ofDays(1)),
        NOW.plus(Duration.ofDays(30)),
        new ArrayList<>(),
        new ArrayList<>(tiers),
        new ArrayList<>(groups));
  }

  private static Map<String, SessionBookingSnapshot.TicketType> types(
      SessionBookingSnapshot.TicketType... ticketTypes) {
    Map<String, SessionBookingSnapshot.TicketType> map = new HashMap<>();
    for (SessionBookingSnapshot.TicketType ticketType : ticketTypes) {
      map.put(ticketType.id(), ticketType);
    }
    return map;
  }

  private static PriceTierSnapshot timeTier(String id, long price, Instant from, Instant until) {
    return new PriceTierSnapshot(id, PriceTierType.TIME, price, from, until, null);
  }

  private static PriceTierSnapshot quantityTier(String id, long price, Integer quantity) {
    return new PriceTierSnapshot(id, PriceTierType.QUANTITY, price, null, null, quantity);
  }

  private static GroupDiscountSnapshot groupPercent(String id, int minQuantity, int rateBp) {
    return new GroupDiscountSnapshot(id, minQuantity, DiscountType.PERCENTAGE, rateBp, null);
  }

  private static GroupDiscountSnapshot groupFixed(String id, int minQuantity, long amount) {
    return new GroupDiscountSnapshot(id, minQuantity, DiscountType.FIXED_AMOUNT, null, amount);
  }

  private static Voucher percentVoucher(long percent, Long cap) {
    return voucher(Voucher.DiscountType.PERCENTAGE, percent, cap);
  }

  private static Voucher fixedVoucher(long amount) {
    return voucher(Voucher.DiscountType.FIXED_AMOUNT, amount, null);
  }

  private static Voucher voucher(Voucher.DiscountType discountType, long value, Long cap) {
    Voucher voucher =
        Voucher.builder()
            .code("TEST")
            .sponsorType(Voucher.SponsorType.ORGANIZER)
            .discountType(discountType)
            .discountValue(value)
            .maxDiscountAmount(cap)
            .maxUsage(100)
            .status(VoucherStatus.ACTIVE)
            .build();
    voucher.setId(UUID.randomUUID());
    return voucher;
  }

  /** A priced line without ticket details, for the voucher rules. */
  private static CheckoutResponse.Line line(
      String typeId, long subtotal, long groupDiscount, boolean withTier) {
    List<CheckoutResponse.Ticket> tickets =
        List.of(new CheckoutResponse.Ticket(null, null, subtotal, withTier ? "tier-1" : null));
    return new CheckoutResponse.Line(
        typeId,
        new LocalizedText("Hạng", "Class"),
        SeatType.GA,
        1,
        subtotal,
        tickets,
        subtotal,
        groupDiscount > 0 ? "group-1" : null,
        groupDiscount);
  }

  private static List<Long> salePrices(CheckoutResponse.Line line) {
    return line.tickets().stream().map(CheckoutResponse.Ticket::salePrice).toList();
  }

  private static CheckoutResponse.Line priceOne(
      ReservationSnapshot reservation,
      SessionBookingSnapshot.TicketType ticketType,
      long soldBefore) {
    List<CheckoutResponse.Line> lines =
        CheckoutPricing.priceLines(
            reservation, types(ticketType), Map.of(ticketType.id(), soldBefore), NOW);
    assertThat(lines).hasSize(1);
    return lines.get(0);
  }

  // ---- giá ưu đãi -------------------------------------------------------------------------

  @Nested
  @DisplayName("Giá ưu đãi (early bird theo thời gian và số lượng)")
  class SalePrice {

    @Test
    @DisplayName("P1: không có ưu đãi hoặc hạng vé không còn trong read model: giữ giá niêm yết")
    void listPriceWithoutOffers() {
      CheckoutResponse.Line plain =
          priceOne(gaOnly(GA, 2, 200_000), type(GA, SeatType.GA, 200_000, List.of(), List.of()), 0);
      assertThat(salePrices(plain)).containsExactly(200_000L, 200_000L);
      assertThat(plain.tickets()).allMatch(ticket -> ticket.priceTierId() == null);
      assertThat(plain.subtotalAmount()).isEqualTo(400_000);
      assertThat(plain.groupDiscountId()).isNull();
      assertThat(plain.groupDiscountAmount()).isZero();

      List<CheckoutResponse.Line> missing =
          CheckoutPricing.priceLines(gaOnly(GA, 1, 200_000), Map.of(), Map.of(), NOW);
      assertThat(missing).hasSize(1);
      assertThat(salePrices(missing.get(0))).containsExactly(200_000L);
      assertThat(missing.get(0).subtotalAmount()).isEqualTo(200_000);
    }

    @Test
    @DisplayName(
        "P2: tier thời gian: bắt đầu đúng lúc này thì áp, kết thúc đúng lúc này hoặc chưa bắt đầu"
            + " thì không, giá không thấp hơn niêm yết bị bỏ qua")
    void timeTierWindowBoundaries() {
      SessionBookingSnapshot.TicketType ticketType =
          type(
              GA,
              SeatType.GA,
              500_000,
              List.of(
                  timeTier("t-starts-now", 400_000, NOW, NOW.plus(Duration.ofDays(1))),
                  timeTier("t-ends-now", 350_000, NOW.minus(Duration.ofDays(1)), NOW),
                  timeTier("t-not-started", 300_000, NOW.plusSeconds(1), null),
                  timeTier("t-above-list", 600_000, null, null),
                  timeTier("t-equal-list", 500_000, null, null)),
              List.of());

      CheckoutResponse.Line line = priceOne(gaOnly(GA, 1, 500_000), ticketType, 0);

      assertThat(line.tickets().get(0).salePrice()).isEqualTo(400_000);
      assertThat(line.tickets().get(0).priceTierId()).isEqualTo("t-starts-now");
    }

    @Test
    @DisplayName(
        "P3: nhiều tier cùng hiệu lực: lấy giá thấp nhất; không tier nào thấp hơn: niêm yết")
    void lowestActiveTierWins() {
      SessionBookingSnapshot.TicketType twoTiers =
          type(
              GA,
              SeatType.GA,
              500_000,
              List.of(
                  timeTier("t-450", 450_000, null, null), timeTier("t-400", 400_000, null, null)),
              List.of());
      assertThat(priceOne(gaOnly(GA, 1, 500_000), twoTiers, 0).tickets().get(0))
          .isEqualTo(new CheckoutResponse.Ticket(null, null, 400_000, "t-400"));

      SessionBookingSnapshot.TicketType onlyAbove =
          type(GA, SeatType.GA, 500_000, List.of(timeTier("t", 500_001, null, null)), List.of());
      assertThat(priceOne(gaOnly(GA, 1, 500_000), onlyAbove, 0).tickets().get(0))
          .isEqualTo(new CheckoutResponse.Ticket(null, null, 500_000, null));
    }

    @Test
    @DisplayName(
        "P4: tier số lượng phủ N vé đầu của suất: đã bán 1/2, giữ 3 vé → 300.000, 400.000, 400.000")
    void quantityTierCoversFirstTicketsOfSession() {
      SessionBookingSnapshot.TicketType ticketType =
          type(
              GA,
              SeatType.GA,
              500_000,
              List.of(
                  timeTier("t-time", 400_000, null, NOW.plus(Duration.ofDays(30))),
                  quantityTier("t-qty", 300_000, 2)),
              List.of());

      CheckoutResponse.Line line = priceOne(gaOnly(GA, 3, 500_000), ticketType, 1);

      assertThat(salePrices(line)).containsExactly(300_000L, 400_000L, 400_000L);
      assertThat(line.tickets().stream().map(CheckoutResponse.Ticket::priceTierId))
          .containsExactly("t-qty", "t-time", "t-time");
      assertThat(line.subtotalAmount()).isEqualTo(1_100_000);
      assertThat(line.listPrice()).isEqualTo(500_000);
    }

    @Test
    @DisplayName(
        "P5: biên tier số lượng: đã bán đúng bằng số lượng thì hết ưu đãi; chưa bán thì đủ 2 vé;"
            + " quantity null thì không áp")
    void quantityTierBoundaries() {
      SessionBookingSnapshot.TicketType ticketType =
          type(GA, SeatType.GA, 500_000, List.of(quantityTier("t-qty", 300_000, 2)), List.of());
      assertThat(salePrices(priceOne(gaOnly(GA, 2, 500_000), ticketType, 2)))
          .containsExactly(500_000L, 500_000L);
      assertThat(salePrices(priceOne(gaOnly(GA, 3, 500_000), ticketType, 0)))
          .containsExactly(300_000L, 300_000L, 500_000L);

      SessionBookingSnapshot.TicketType noQuantity =
          type(GA, SeatType.GA, 500_000, List.of(quantityTier("t-null", 300_000, null)), List.of());
      assertThat(salePrices(priceOne(gaOnly(GA, 1, 500_000), noQuantity, 0)))
          .containsExactly(500_000L);
    }

    @Test
    @DisplayName("P6: ghế và vé đứng tách dòng theo hạng vé, ghế giữ seatId và giá theo thứ tự giữ")
    void seatsAndGaArePricedPerTicketType() {
      SessionBookingSnapshot.TicketType vip =
          type(
              VIP,
              SeatType.NUMBERED,
              1_000_000,
              List.of(quantityTier("t-vip", 800_000, 1)),
              List.of());
      SessionBookingSnapshot.TicketType balcony =
          type(BALCONY, SeatType.GA, 200_000, List.of(), List.of());
      ReservationSnapshot reservation =
          reservation(
              List.of(seat("A1", VIP, 1_000_000), seat("A2", VIP, 1_000_000)),
              List.of(ga(BALCONY, 1, 200_000)));

      List<CheckoutResponse.Line> lines =
          CheckoutPricing.priceLines(reservation, types(vip, balcony), Map.of(VIP, 0L), NOW);

      assertThat(lines).hasSize(2);
      CheckoutResponse.Line vipLine = lines.get(0);
      assertThat(vipLine.seatType()).isEqualTo(SeatType.NUMBERED);
      assertThat(vipLine.tickets())
          .containsExactly(
              new CheckoutResponse.Ticket("A1", "A1", 800_000, "t-vip"),
              new CheckoutResponse.Ticket("A2", "A2", 1_000_000, null));
      assertThat(vipLine.subtotalAmount()).isEqualTo(1_800_000);
      assertThat(lines.get(1).seatType()).isEqualTo(SeatType.GA);
      assertThat(lines.get(1).subtotalAmount()).isEqualTo(200_000);
    }
  }

  // ---- giảm nhóm --------------------------------------------------------------------------

  @Nested
  @DisplayName("Giảm nhóm theo số lượng tối thiểu của một hạng vé")
  class GroupDiscount {

    private CheckoutResponse.Line priceGa(
        int quantity, long price, GroupDiscountSnapshot... groups) {
      return priceOne(
          gaOnly(GA, quantity, price), type(GA, SeatType.GA, price, List.of(), List.of(groups)), 0);
    }

    @Test
    @DisplayName("G1: biên số lượng tối thiểu 3: 2 vé không giảm, 3 vé giảm 10% của tạm tính dòng")
    void minimumQuantityBoundary() {
      GroupDiscountSnapshot tenPercentFrom3 = groupPercent("g-3", 3, 1_000);

      CheckoutResponse.Line two = priceGa(2, 500_000, tenPercentFrom3);
      assertThat(two.groupDiscountId()).isNull();
      assertThat(two.groupDiscountAmount()).isZero();

      CheckoutResponse.Line three = priceGa(3, 500_000, tenPercentFrom3);
      assertThat(three.subtotalAmount()).isEqualTo(1_500_000);
      assertThat(three.groupDiscountId()).isEqualTo("g-3");
      assertThat(three.groupDiscountAmount()).isEqualTo(150_000);
    }

    @Test
    @DisplayName("G2: phần trăm làm tròn xuống đồng: 10% của 999.999 = 99.999")
    void percentageRoundsDown() {
      CheckoutResponse.Line line = priceGa(3, 333_333, groupPercent("g", 3, 1_000));
      assertThat(line.subtotalAmount()).isEqualTo(999_999);
      assertThat(line.groupDiscountAmount()).isEqualTo(99_999);
    }

    @Test
    @DisplayName("G3: nhiều mức cùng đạt: chọn mức giảm nhiều tiền nhất")
    void largestGroupDiscountWins() {
      GroupDiscountSnapshot fixed100kFrom2 = groupFixed("g-fixed", 2, 100_000);
      GroupDiscountSnapshot tenPercentFrom3 = groupPercent("g-pct", 3, 1_000);

      CheckoutResponse.Line expensive = priceGa(3, 500_000, fixed100kFrom2, tenPercentFrom3);
      assertThat(expensive.groupDiscountId()).isEqualTo("g-pct");
      assertThat(expensive.groupDiscountAmount()).isEqualTo(150_000);

      CheckoutResponse.Line cheap = priceGa(3, 300_000, fixed100kFrom2, tenPercentFrom3);
      assertThat(cheap.groupDiscountId()).isEqualTo("g-fixed");
      assertThat(cheap.groupDiscountAmount()).isEqualTo(100_000);
    }

    @Test
    @DisplayName("G4: giảm cố định lớn hơn tạm tính dòng: chỉ giảm bằng tạm tính, dòng về 0")
    void fixedGroupDiscountCappedAtSubtotal() {
      CheckoutResponse.Line line = priceGa(2, 200_000, groupFixed("g", 2, 1_000_000));
      assertThat(line.subtotalAmount()).isEqualTo(400_000);
      assertThat(line.groupDiscountAmount()).isEqualTo(400_000);
    }

    @Test
    @DisplayName(
        "G5: giảm nhóm tính trên giá đã áp tier, và đếm số vé theo từng hạng, không gộp đơn")
    void groupDiscountPerTicketTypeOnSalePrice() {
      SessionBookingSnapshot.TicketType gaType =
          type(
              GA,
              SeatType.GA,
              500_000,
              List.of(timeTier("t", 400_000, null, null)),
              List.of(groupPercent("g-ga", 3, 1_000)));
      SessionBookingSnapshot.TicketType vipType =
          type(
              VIP,
              SeatType.NUMBERED,
              1_000_000,
              List.of(),
              List.of(groupPercent("g-vip", 3, 1_000)));

      List<CheckoutResponse.Line> threeGa =
          CheckoutPricing.priceLines(gaOnly(GA, 3, 500_000), types(gaType), Map.of(), NOW);
      assertThat(threeGa.get(0).subtotalAmount()).isEqualTo(1_200_000);
      assertThat(threeGa.get(0).groupDiscountAmount()).isEqualTo(120_000);

      // 2 VIP + 2 GA = 4 tickets, but each line has only 2 (< 3).
      ReservationSnapshot mixed =
          reservation(
              List.of(seat("A1", VIP, 1_000_000), seat("A2", VIP, 1_000_000)),
              List.of(ga(GA, 2, 500_000)));
      List<CheckoutResponse.Line> lines =
          CheckoutPricing.priceLines(mixed, types(gaType, vipType), Map.of(), NOW);
      assertThat(lines).extracting(CheckoutResponse.Line::groupDiscountAmount).containsOnly(0L);
    }
  }

  // ---- voucher ----------------------------------------------------------------------------

  @Nested
  @DisplayName("Voucher trên các dòng đã tính giá")
  class VoucherDiscountRules {

    @Test
    @DisplayName("V1: phần trăm dưới trần, đúng bằng trần, vượt trần")
    void percentageAndCap() {
      Voucher tenPercentCap150k = percentVoucher(10, 150_000L);
      assertThat(
              CheckoutPricing.voucherDiscount(
                  tenPercentCap150k, List.of(line(GA, 1_000_000, 0, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 100_000));
      assertThat(
              CheckoutPricing.voucherDiscount(
                  tenPercentCap150k, List.of(line(GA, 1_500_000, 0, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 150_000));
      assertThat(
              CheckoutPricing.voucherDiscount(
                  tenPercentCap150k, List.of(line(GA, 3_300_000, 210_000, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 150_000));
    }

    @Test
    @DisplayName("V2: phần trăm làm tròn xuống: 10% của 999.999 = 99.999")
    void percentageRoundsDown() {
      assertThat(
              CheckoutPricing.voucherDiscount(
                      percentVoucher(10, 1_000_000L), List.of(line(GA, 999_999, 0, false)))
                  .discountAmount())
          .isEqualTo(99_999);
    }

    @Test
    @DisplayName(
        "V3: tính trên tạm tính sau giảm nhóm: 1.500.000 - 150.000 = 1.350.000, 10% = 135.000")
    void baseIsAfterGroupDiscount() {
      assertThat(
              CheckoutPricing.voucherDiscount(
                      percentVoucher(10, 1_000_000L), List.of(line(GA, 1_500_000, 150_000, false)))
                  .discountAmount())
          .isEqualTo(135_000);
    }

    @Test
    @DisplayName("V4: cố định; lớn hơn nền thì chỉ giảm bằng nền (không âm); 100% thì về 0")
    void fixedAmountAndCapAtBase() {
      assertThat(
              CheckoutPricing.voucherDiscount(
                  fixedVoucher(50_000), List.of(line(GA, 200_000, 0, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 50_000));
      assertThat(
              CheckoutPricing.voucherDiscount(
                  fixedVoucher(500_000), List.of(line(GA, 200_000, 50_000, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 150_000));
      assertThat(
              CheckoutPricing.voucherDiscount(
                      percentVoucher(100, 10_000_000L), List.of(line(GA, 700_000, 0, false)))
                  .discountAmount())
          .isEqualTo(700_000);
    }

    @Test
    @DisplayName(
        "V5: biên giá trị đơn tối thiểu: đúng bằng mức thì áp, thiếu 1 đồng thì MIN_ORDER_NOT_MET;"
            + " so trên tạm tính trước giảm nhóm")
    void minimumOrderBoundary() {
      List<CheckoutResponse.Line> lines = List.of(line(GA, 1_500_000, 150_000, false));

      Voucher exact = fixedVoucher(50_000);
      exact.setMinOrderAmount(1_500_000);
      assertThat(CheckoutPricing.voucherDiscount(exact, lines))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 50_000));

      Voucher oneMore = fixedVoucher(50_000);
      oneMore.setMinOrderAmount(1_500_001);
      assertThat(CheckoutPricing.voucherDiscount(oneMore, lines))
          .isEqualTo(
              new CheckoutPricing.VoucherDiscount(ErrorCode.BOOKING_VOUCHER_MIN_ORDER_NOT_MET, 0));
    }

    @Test
    @DisplayName(
        "V6: giới hạn hạng vé: chỉ tính trên dòng thuộc hạng; không dòng nào thuộc hạng thì"
            + " TICKET_TYPE_NOT_APPLICABLE")
    void ticketTypeScope() {
      List<CheckoutResponse.Line> lines =
          List.of(line(VIP, 2_000_000, 100_000, false), line(GA, 1_000_000, 0, false));

      Voucher vipOnly = percentVoucher(10, 1_000_000L);
      vipOnly.setTicketTypeIds(List.of(UUID.fromString(VIP)));
      assertThat(CheckoutPricing.voucherDiscount(vipOnly, lines).discountAmount())
          .isEqualTo(190_000);

      Voucher vipOnlyMin = fixedVoucher(50_000);
      vipOnlyMin.setTicketTypeIds(List.of(UUID.fromString(VIP)));
      vipOnlyMin.setMinOrderAmount(2_000_001);
      assertThat(CheckoutPricing.voucherDiscount(vipOnlyMin, lines).blocker())
          .as("minimum order counts only the eligible lines (3.000.000 overall)")
          .isEqualTo(ErrorCode.BOOKING_VOUCHER_MIN_ORDER_NOT_MET);

      Voucher balconyOnly = fixedVoucher(50_000);
      balconyOnly.setTicketTypeIds(List.of(UUID.fromString(BALCONY)));
      assertThat(CheckoutPricing.voucherDiscount(balconyOnly, lines))
          .isEqualTo(
              new CheckoutPricing.VoucherDiscount(
                  ErrorCode.BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE, 0));
    }

    @Test
    @DisplayName(
        "V7: không áp cùng ưu đãi tự động: bỏ dòng có tier hoặc giảm nhóm; không còn dòng nào thì"
            + " NOT_COMBINABLE; không đánh dấu thì cộng dồn trên giá ưu đãi")
    void excludeAutomaticOffers() {
      CheckoutResponse.Line withTier = line(GA, 1_100_000, 0, true);
      CheckoutResponse.Line withGroup = line(VIP, 2_000_000, 100_000, false);
      CheckoutResponse.Line plain = line(BALCONY, 200_000, 0, false);

      Voucher noCombo = percentVoucher(20, 5_000_000L);
      noCombo.setExcludeAutomaticOffers(true);
      assertThat(CheckoutPricing.voucherDiscount(noCombo, List.of(withTier, withGroup, plain)))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 40_000));
      assertThat(CheckoutPricing.voucherDiscount(noCombo, List.of(withTier, withGroup)))
          .isEqualTo(
              new CheckoutPricing.VoucherDiscount(ErrorCode.BOOKING_VOUCHER_NOT_COMBINABLE, 0));

      Voucher combinable = percentVoucher(20, 5_000_000L);
      assertThat(
              CheckoutPricing.voucherDiscount(combinable, List.of(withTier, withGroup, plain))
                  .discountAmount())
          .isEqualTo((1_100_000 + 1_900_000 + 200_000) * 20 / 100);
    }

    @Test
    @DisplayName(
        "V8: vé 0 đồng: đơn chỉ gồm vé 0đ hoặc nền về 0 sau giảm nhóm thì FREE_ORDER; có vé trả"
            + " tiền thì áp trên vé đó")
    void freeOrders() {
      assertThat(
              CheckoutPricing.voucherDiscount(
                  fixedVoucher(50_000), List.of(line(GA, 0, 0, false), line(VIP, 0, 0, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(ErrorCode.BOOKING_VOUCHER_FREE_ORDER, 0));
      assertThat(
              CheckoutPricing.voucherDiscount(
                  fixedVoucher(50_000), List.of(line(GA, 400_000, 400_000, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(ErrorCode.BOOKING_VOUCHER_FREE_ORDER, 0));
      assertThat(
              CheckoutPricing.voucherDiscount(
                  fixedVoucher(50_000),
                  List.of(line(GA, 0, 0, false), line(VIP, 30_000, 0, false))))
          .isEqualTo(new CheckoutPricing.VoucherDiscount(null, 30_000));
    }
  }
}
