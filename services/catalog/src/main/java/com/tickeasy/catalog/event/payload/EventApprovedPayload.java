package com.tickeasy.catalog.event.payload;

import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;

/**
 * Payload of {@code EVENT_APPROVED} v1: the full sale snapshot Booking needs to build its read
 * model and Redis inventory. Field names and shapes follow {@code
 * libs/tickeasy-contracts/event-contracts/schemas/event-lifecycle/event-approved.v1.schema.json};
 * any change there is a contract change for every consumer.
 *
 * @param catalogEventId UUID of the event
 * @param categoryId ObjectId hex of the category, null when the event has none
 * @param approvedAt moment of this approval
 * @param revision event revision after the approval, so consumers can drop older snapshots
 * @param currency always VND
 */
public record EventApprovedPayload(
    String catalogEventId,
    String orgId,
    String categoryId,
    String slug,
    LocalizedText name,
    EventStatus status,
    Instant saleStartAt,
    Instant saleEndAt,
    Instant approvedAt,
    Long revision,
    Integer feeRateBp,
    FeeSource feeSource,
    String currency,
    boolean salesPaused,
    LocalizedText venueName,
    LocalizedText venueAddress,
    VenueLocation venueLocation,
    LocalizedText cityName,
    SalesPolicy salesPolicy,
    RefundPolicy refundPolicy,
    List<TicketType> ticketTypes,
    List<Session> sessions) {

  /** Vietnamese text is required, English optional. */
  public record LocalizedText(String vi, String en) {}

  public record VenueLocation(double lat, double lng) {}

  public record SalesPolicy(
      Integer maxTicketsPerAccount,
      boolean waitingRoomEnabled,
      boolean recipientIdentityRequired) {}

  public record RefundPolicy(
      RefundPolicyType type, String version, String configVersion, List<RefundTier> tiers) {}

  public record RefundTier(int minHoursBeforeSession, int refundRateBp) {}

  /**
   * @param ticketTypeId UUID of the ticket class
   * @param zoneIds seat map zones the ticket class sells
   */
  public record TicketType(
      String ticketTypeId,
      LocalizedText name,
      SeatType seatType,
      Long price,
      Integer totalQuantity,
      Integer maxPerOrder,
      Instant saleStartAt,
      Instant saleEndAt,
      List<String> zoneIds,
      List<PriceTier> priceTiers,
      List<GroupDiscount> groupDiscounts) {}

  /**
   * @param priceTierId ObjectId hex
   */
  public record PriceTier(
      String priceTierId,
      PriceTierType type,
      Long price,
      Instant startsAt,
      Instant endsAt,
      Integer quantity) {}

  /**
   * @param groupDiscountId ObjectId hex
   * @param discountRateBp set for PERCENTAGE only
   * @param discountAmount set for FIXED_AMOUNT only
   */
  public record GroupDiscount(
      String groupDiscountId,
      Integer minQuantity,
      DiscountType discountType,
      Integer discountRateBp,
      Long discountAmount) {}

  /**
   * @param sessionId UUID of the session
   * @param seatMapId ObjectId hex of the session seat map snapshot, null without one
   * @param seats numbered seats of the seat map; empty for general admission only
   */
  public record Session(
      String sessionId,
      Integer sessionNo,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      EventSessionStatus status,
      String seatMapId,
      List<Zone> zones,
      List<Seat> seats) {}

  /**
   * @param type SEATED or GA
   */
  public record Zone(String zoneId, String name, String color, String type, Integer capacity) {}

  /**
   * @param seatId ObjectId hex of the seat
   */
  public record Seat(
      String seatId, String zoneId, String row, Integer col, String label, Integer x, Integer y) {}
}
