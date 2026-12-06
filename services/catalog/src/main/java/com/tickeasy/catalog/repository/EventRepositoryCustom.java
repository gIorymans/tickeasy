package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;

/**
 * Atomic event writes that succeed only while the document still matches the state the caller
 * loaded: same revision, status, approval data and update time. A lost race changes nothing and is
 * reported to the caller, which turns it into a conflict. Every successful write bumps {@code
 * revision}.
 */
public interface EventRepositoryCustom {

  /**
   * Writes the content fields (name, category, venue, description, rules, FAQs) held by {@code
   * event}, which must be unchanged in every other respect since it was loaded.
   *
   * @return the stored event, or empty if the event changed concurrently
   */
  Optional<Event> updateContentIfUnchanged(Event event);

  /** Marks the event deleted at {@code deletedAt}; false if the event changed concurrently. */
  boolean softDeleteIfUnchanged(Event event, Instant deletedAt);

  /** Replaces the banner URL; false if the event changed concurrently. */
  boolean updateBannerIfUnchanged(Event event, String bannerUrl);

  /** Selects the seat-map template; false if the event changed concurrently. */
  boolean updateSeatMapTemplateIfUnchanged(Event event, ObjectId seatMapTemplateId);

  /** Replaces the event's own general admission zones; false if changed concurrently. */
  boolean updateCustomZonesIfUnchanged(Event event, List<Event.CustomZone> customZones);

  /** Replaces the ticket types and the derived price bounds; false if changed concurrently. */
  boolean updateTicketClassesIfUnchanged(
      Event event, List<Event.TicketClass> ticketClasses, long minPrice, long maxPrice);

  /**
   * Replaces the sales policy and the sale window, which every ticket type carries too; false if
   * the event changed concurrently.
   *
   * @param ticketClasses the ticket types with the new window, or null to leave them untouched
   */
  boolean updateSalesPolicyIfUnchanged(
      Event event,
      Event.SalesPolicy salesPolicy,
      Instant saleStartAt,
      Instant saleEndAt,
      List<Event.TicketClass> ticketClasses);

  /** Replaces the refund policy; false if the event changed concurrently. */
  boolean updateRefundPolicyIfUnchanged(Event event, Event.RefundPolicy refundPolicy);

  /** Only bumps {@code revision}, for changes to child documents; false if changed concurrently. */
  boolean touchIfUnchanged(Event event);

  /**
   * Sets {@code isFeatured} on an undeleted PUBLISHED event. Home-page placement is not event
   * content, so neither {@code revision} nor {@code updatedAt} changes and organizer edits in
   * progress are not invalidated.
   *
   * @return false if the event is missing, deleted or no longer PUBLISHED
   */
  boolean markFeaturedIfPublished(UUID eventId);

  /** Clears {@code isFeatured} without touching revision or update time; false if missing. */
  boolean unmarkFeatured(UUID eventId);

  /** Number of undeleted events per category ID, any status; categories without events absent. */
  Map<ObjectId, Long> countUndeletedByCategory();

  /** Slugs of the undeleted events of one category, for public cache eviction. */
  List<String> findUndeletedSlugsByCategory(ObjectId categoryId);

  /** IDs of the undeleted events of one category, for search projection synchronization. */
  List<UUID> findUndeletedIdsByCategory(ObjectId categoryId);
}
