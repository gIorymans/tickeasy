package com.tickeasy.booking.service.support;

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
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Prices a reservation at checkout (discount-promotion-business 1, 3.1, 3.2). All amounts are whole
 * VND; percentages round down.
 *
 * <ol>
 *   <li>Sale price of each ticket: the lowest active early bird tier below the list price, else the
 *       list price. A {@code QUANTITY} tier covers the first {@code quantity} tickets of the ticket
 *       type sold in the session.
 *   <li>Group discount per ticket type: the largest one whose {@code minQuantity} the line reaches,
 *       on the line subtotal.
 *   <li>Voucher: on the eligible lines after their group discount, capped at that amount.
 * </ol>
 *
 * Shared with order creation so the order gets the amounts the buyer saw.
 */
public final class CheckoutPricing {

  private static final long BASIS_POINTS = 10_000;
  private static final long PERCENT = 100;

  /**
   * Outcome of a voucher on the priced lines.
   *
   * @param blocker why the voucher does not apply, or null when it does
   * @param discountAmount 0 while {@code blocker} is set
   */
  public record VoucherDiscount(ErrorCode blocker, long discountAmount) {}

  /** Held tickets of one ticket type, in the order they were held. */
  private record HeldTickets(
      String ticketTypeId,
      LocalizedText name,
      long listPrice,
      List<ReservationResponse.Seat> seats,
      int gaQuantity) {}

  private CheckoutPricing() {}

  /**
   * Prices the tickets of a reservation by ticket type.
   *
   * @param ticketTypes current read model of the event by ticket type id; a ticket type missing
   *     from it keeps its list price without offers
   * @param soldByTicketType tickets already sold in the session per ticket type, needed only for
   *     ticket types with a {@code QUANTITY} tier
   */
  public static List<CheckoutResponse.Line> priceLines(
      ReservationSnapshot reservation,
      Map<String, SessionBookingSnapshot.TicketType> ticketTypes,
      Map<String, Long> soldByTicketType,
      Instant now) {
    List<CheckoutResponse.Line> lines = new ArrayList<>();
    for (HeldTickets held : groupByTicketType(reservation)) {
      SessionBookingSnapshot.TicketType ticketType = ticketTypes.get(held.ticketTypeId());
      List<PriceTierSnapshot> tiers = List.of();
      List<GroupDiscountSnapshot> groupDiscounts = List.of();
      if (ticketType != null) {
        tiers = ticketType.priceTiers();
        groupDiscounts = ticketType.groupDiscounts();
      }
      long sold = soldByTicketType.getOrDefault(held.ticketTypeId(), 0L);

      List<CheckoutResponse.Ticket> tickets = new ArrayList<>();
      int quantity = held.seats().size() + held.gaQuantity();
      for (int i = 0; i < quantity; i++) {
        PriceTierSnapshot tier = bestTier(tiers, held.listPrice(), sold + i, now);
        long salePrice = tier == null ? held.listPrice() : tier.price();
        String tierId = tier == null ? null : tier.priceTierId();
        String seatId = null;
        String seatLabel = null;
        if (i < held.seats().size()) {
          seatId = held.seats().get(i).seatId();
          seatLabel = held.seats().get(i).label();
        }
        tickets.add(new CheckoutResponse.Ticket(seatId, seatLabel, salePrice, tierId));
      }

      long subtotal = 0;
      for (CheckoutResponse.Ticket ticket : tickets) {
        subtotal += ticket.salePrice();
      }
      GroupDiscountSnapshot groupDiscount = bestGroupDiscount(groupDiscounts, quantity, subtotal);
      long groupDiscountAmount = 0;
      String groupDiscountId = null;
      if (groupDiscount != null) {
        groupDiscountAmount = groupDiscountAmount(groupDiscount, subtotal);
        groupDiscountId = groupDiscount.groupDiscountId();
      }
      SeatType seatType = held.seats().isEmpty() ? SeatType.GA : SeatType.NUMBERED;
      lines.add(
          new CheckoutResponse.Line(
              held.ticketTypeId(),
              held.name(),
              seatType,
              quantity,
              held.listPrice(),
              tickets,
              subtotal,
              groupDiscountId,
              groupDiscountAmount));
    }
    return lines;
  }

  /** Whether a ticket type has a tier limited by quantity, which needs the sold count. */
  public static boolean hasQuantityTier(SessionBookingSnapshot.TicketType ticketType) {
    for (PriceTierSnapshot tier : ticketType.priceTiers()) {
      if (tier.type() == PriceTierType.QUANTITY) {
        return true;
      }
    }
    return false;
  }

  /**
   * Checks the voucher rules that depend on the priced tickets and computes its discount. Status,
   * period, event scope and usage limits are checked by the caller.
   */
  public static VoucherDiscount voucherDiscount(
      Voucher voucher, List<CheckoutResponse.Line> lines) {
    long orderSubtotal = 0;
    for (CheckoutResponse.Line line : lines) {
      orderSubtotal += line.subtotalAmount();
    }
    if (orderSubtotal == 0) {
      return new VoucherDiscount(ErrorCode.BOOKING_VOUCHER_FREE_ORDER, 0);
    }

    List<CheckoutResponse.Line> matching = new ArrayList<>();
    for (CheckoutResponse.Line line : lines) {
      boolean allTypes = voucher.getTicketTypeIds().isEmpty();
      if (allTypes || voucher.getTicketTypeIds().contains(UUID.fromString(line.ticketTypeId()))) {
        matching.add(line);
      }
    }
    if (matching.isEmpty()) {
      return new VoucherDiscount(ErrorCode.BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE, 0);
    }

    List<CheckoutResponse.Line> eligible = new ArrayList<>();
    for (CheckoutResponse.Line line : matching) {
      if (!voucher.isExcludeAutomaticOffers() || !hasAutomaticOffer(line)) {
        eligible.add(line);
      }
    }
    if (eligible.isEmpty()) {
      return new VoucherDiscount(ErrorCode.BOOKING_VOUCHER_NOT_COMBINABLE, 0);
    }

    long eligibleSubtotal = 0;
    long base = 0;
    for (CheckoutResponse.Line line : eligible) {
      eligibleSubtotal += line.subtotalAmount();
      base += line.subtotalAmount() - line.groupDiscountAmount();
    }
    if (base <= 0) {
      return new VoucherDiscount(ErrorCode.BOOKING_VOUCHER_FREE_ORDER, 0);
    }
    if (eligibleSubtotal < voucher.getMinOrderAmount()) {
      return new VoucherDiscount(ErrorCode.BOOKING_VOUCHER_MIN_ORDER_NOT_MET, 0);
    }

    long discount;
    if (voucher.getDiscountType() == Voucher.DiscountType.PERCENTAGE) {
      discount = base * voucher.getDiscountValue() / PERCENT;
      if (voucher.getMaxDiscountAmount() != null) {
        discount = Math.min(discount, voucher.getMaxDiscountAmount());
      }
    } else {
      discount = voucher.getDiscountValue();
    }
    return new VoucherDiscount(null, Math.min(discount, base));
  }

  /**
   * Ticket types whose lines the voucher discounts: those it targets, minus those with an early
   * bird or group price when the voucher excludes automatic offers. Used to spread the discount of
   * {@link #voucherDiscount} over the tickets it applies to.
   */
  public static Set<String> voucherEligibleTicketTypeIds(
      Voucher voucher, List<CheckoutResponse.Line> lines) {
    Set<String> eligible = new HashSet<>();
    for (CheckoutResponse.Line line : lines) {
      boolean allTypes = voucher.getTicketTypeIds().isEmpty();
      boolean targeted =
          allTypes || voucher.getTicketTypeIds().contains(UUID.fromString(line.ticketTypeId()));
      boolean combinable = !voucher.isExcludeAutomaticOffers() || !hasAutomaticOffer(line);
      if (targeted && combinable) {
        eligible.add(line.ticketTypeId());
      }
    }
    return eligible;
  }

  private static List<HeldTickets> groupByTicketType(ReservationSnapshot reservation) {
    // A ticket type is either NUMBERED or GA, so seats and GA items never share one.
    Map<String, List<ReservationResponse.Seat>> seatsByType = new LinkedHashMap<>();
    for (ReservationResponse.Seat seat : reservation.seats()) {
      seatsByType.computeIfAbsent(seat.ticketTypeId(), key -> new ArrayList<>()).add(seat);
    }
    List<HeldTickets> result = new ArrayList<>();
    for (Map.Entry<String, List<ReservationResponse.Seat>> entry : seatsByType.entrySet()) {
      ReservationResponse.Seat first = entry.getValue().get(0);
      result.add(
          new HeldTickets(
              entry.getKey(), first.ticketTypeName(), first.listPrice(), entry.getValue(), 0));
    }
    for (ReservationResponse.GaItem item : reservation.gaItems()) {
      result.add(
          new HeldTickets(
              item.ticketTypeId(),
              item.ticketTypeName(),
              item.listPrice(),
              List.of(),
              item.quantity()));
    }
    return result;
  }

  /**
   * Lowest tier active now for the ticket at {@code position} (0-based among the tickets of the
   * type sold in the session), or null when no tier is below the list price.
   */
  private static PriceTierSnapshot bestTier(
      List<PriceTierSnapshot> tiers, long listPrice, long position, Instant now) {
    PriceTierSnapshot best = null;
    long bestPrice = listPrice;
    for (PriceTierSnapshot tier : tiers) {
      boolean started = tier.startsAt() == null || !now.isBefore(tier.startsAt());
      boolean notEnded = tier.endsAt() == null || now.isBefore(tier.endsAt());
      boolean inQuantity =
          tier.type() != PriceTierType.QUANTITY
              || (tier.quantity() != null && position < tier.quantity());
      if (started && notEnded && inQuantity && tier.price() < bestPrice) {
        best = tier;
        bestPrice = tier.price();
      }
    }
    return best;
  }

  private static GroupDiscountSnapshot bestGroupDiscount(
      List<GroupDiscountSnapshot> discounts, int quantity, long subtotal) {
    GroupDiscountSnapshot best = null;
    long bestAmount = 0;
    for (GroupDiscountSnapshot discount : discounts) {
      if (quantity < discount.minQuantity()) {
        continue;
      }
      long amount = groupDiscountAmount(discount, subtotal);
      if (amount > bestAmount) {
        best = discount;
        bestAmount = amount;
      }
    }
    return best;
  }

  private static long groupDiscountAmount(GroupDiscountSnapshot discount, long subtotal) {
    long amount;
    if (discount.discountType() == DiscountType.PERCENTAGE) {
      long rateBp = discount.discountRateBp() == null ? 0 : discount.discountRateBp();
      amount = subtotal * rateBp / BASIS_POINTS;
    } else {
      amount = discount.discountAmount() == null ? 0 : discount.discountAmount();
    }
    return Math.min(amount, subtotal);
  }

  private static boolean hasAutomaticOffer(CheckoutResponse.Line line) {
    if (line.groupDiscountAmount() > 0) {
      return true;
    }
    for (CheckoutResponse.Ticket ticket : line.tickets()) {
      if (ticket.priceTierId() != null) {
        return true;
      }
    }
    return false;
  }
}
