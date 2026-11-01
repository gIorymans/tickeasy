package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;

/**
 * Public event detail. Excludes organization identifiers, locked fees, approval history, inventory
 * totals and check-in configuration. This record is stored in Redis as JSON; bump the cache key
 * version when changing its shape incompatibly.
 */
public record PublicEventDetailResponse(
    String id,
    String slug,
    LocalizedText name,
    Category category,
    Venue venue,
    LocalizedText description,
    String bannerUrl,
    Instant saleStartAt,
    Instant saleEndAt,
    EventStatus status,
    boolean salePaused,
    boolean featured,
    Long minPrice,
    Long maxPrice,
    String currency,
    LocalizedText rules,
    RefundPolicy refundPolicy,
    List<Faq> faqs,
    List<TicketType> ticketTypes,
    List<Session> sessions,
    SalesPolicy salesPolicy,
    Cancellation cancellation,
    Instant updatedAt) {

  /** Category of the event. */
  public record Category(String id, String slug, LocalizedText name) {}

  /** Venue with GeoJSON position. */
  public record Venue(LocalizedText name, City city, LocalizedText address, Location location) {}

  /** City reference. */
  public record City(String code, LocalizedText name) {}

  /** GeoJSON point; coordinates are [longitude, latitude]. */
  public record Location(String type, List<Double> coordinates) {}

  /** Refund policy chosen by the organizer. */
  public record RefundPolicy(
      RefundPolicyType type, String version, LocalizedText description, List<RefundTier> tiers) {}

  /** Refund rate applied when the buyer cancels at least the given hours before the session. */
  public record RefundTier(Integer minHoursBeforeSession, Integer refundRateBp) {}

  /** Frequently asked question. */
  public record Faq(LocalizedText question, LocalizedText answer) {}

  /** Ticket type with its zones, automatic price tiers and group discount. */
  public record TicketType(
      String id,
      LocalizedText name,
      Long price,
      String currency,
      SeatType seatType,
      List<Zone> zones,
      Integer maxPerOrder,
      Instant saleStartAt,
      Instant saleEndAt,
      List<PriceTier> priceTiers,
      GroupDiscount groupDiscount) {}

  /** Seat-map zone sold by a ticket type; name, color and type are null if the zone is unknown. */
  public record Zone(String id, String name, String color, String type) {}

  /** Time or quantity based discounted price; quantity is the configured allocation. */
  public record PriceTier(
      String id,
      PriceTierType type,
      Long price,
      Instant startsAt,
      Instant endsAt,
      Integer quantity) {}

  /** Automatic discount for orders reaching a minimum ticket quantity. */
  public record GroupDiscount(
      String id,
      Integer minQuantity,
      com.tickeasy.common.enums.DiscountType discountType,
      Integer discountRateBp,
      Long discountAmount) {}

  /** Scheduled, cancelled or completed session; cancelled sessions stay listed. */
  public record Session(
      String id, Integer sessionNo, Instant startsAt, Instant endsAt, EventSessionStatus status) {}

  /** Buyer-facing sales limits; a null limit means the platform default applies. */
  public record SalesPolicy(
      Integer maxTicketsPerAccount,
      boolean waitingRoomEnabled,
      boolean recipientIdentityRequired) {}

  /** Cancellation notice shown to buyers; the internal reason is never exposed. */
  public record Cancellation(Instant cancelledAt, String announcementText) {}
}
