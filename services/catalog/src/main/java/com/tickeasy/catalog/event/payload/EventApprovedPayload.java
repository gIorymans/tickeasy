package com.tickeasy.catalog.event.payload;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record EventApprovedPayload(
    UUID eventId,
    UUID orgId,
    String slug,
    Category.LocalizedString name,
    VenueInfo venue,
    Instant saleStartAt,
    Instant saleEndAt,
    Integer feeRateBp,
    FeeSource feeSource,
    Instant firstApprovedAt,
    SalesPolicyInfo salesPolicy,
    RefundPolicyInfo refundPolicy,
    List<CustomZoneInfo> customZones,
    List<TicketClassInfo> ticketClasses,
    List<SessionInfo> sessions) {

  public record VenueInfo(Category.LocalizedString name, String cityCode, Integer maxCapacity) {}

  public record SalesPolicyInfo(
      Integer maxTicketsPerAccount,
      boolean waitingRoomEnabled,
      boolean recipientIdentityRequired) {}

  public record RefundPolicyInfo(
      RefundPolicyType type, Integer version, String configVersion, List<RefundTierInfo> tiers) {}

  public record RefundTierInfo(int cutoffHoursBeforeStart, int refundRateBp) {}

  public record CustomZoneInfo(String id, String name, String color, Integer capacity) {}

  public record TicketClassInfo(
      String id,
      String name,
      Long price,
      Integer totalQuantity,
      SeatType seatType,
      List<String> zones,
      Integer maxPerOrder,
      Instant saleStartAt,
      Instant saleEndAt,
      List<PriceTierInfo> priceTiers,
      List<GroupDiscountInfo> groupDiscounts) {}

  public record PriceTierInfo(
      String id,
      PriceTierType type,
      Long price,
      Instant startsAt,
      Instant endsAt,
      Integer quantity) {}

  public record GroupDiscountInfo(
      String id,
      Category.LocalizedString name,
      Integer minQuantity,
      DiscountType discountType,
      Integer discountValue) {}

  public record SessionInfo(
      String sessionId,
      Integer sessionNo,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      String seatMapId,
      List<SeatMapZoneInfo> zones,
      List<SeatInfo> seats) {}

  public record SeatMapZoneInfo(String id, String name, String type, Integer capacity) {}

  public record SeatInfo(String id, String zoneId, String row, Integer number, String status) {}
}
