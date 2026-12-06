package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.function.BooleanSupplier;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.stereotype.Component;

/**
 * Writes event changes under the revision guard of {@link EventRepository}. A write that lost a
 * race with another change becomes {@code CATALOG_EVENT_CONCURRENT_UPDATE}; a committed write
 * evicts the public detail cache, which the cache defers to the transaction commit when one is
 * active.
 */
@Component
@RequiredArgsConstructor
public class GuardedEventWriter {
  private final EventRepository events;
  private final PublicEventCache publicCache;
  private final ApplicationEventPublisher eventPublisher;

  /** Stores the content fields held by {@code event} and returns the stored document. */
  public Event updateContent(Event event) {
    Event stored =
        events
            .updateContentIfUnchanged(event)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE));
    publicCache.evictDetail(event.getSlug());
    eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(event.getId()));
    return stored;
  }

  /** Soft deletes the event. */
  public void softDelete(Event event) {
    commit(event, () -> events.softDeleteIfUnchanged(event, Instant.now()));
  }

  /** Replaces the banner URL. */
  public void updateBanner(Event event, String bannerUrl) {
    commit(event, () -> events.updateBannerIfUnchanged(event, bannerUrl));
  }

  /** Selects the seat-map template. */
  public void updateSeatMapTemplate(Event event, ObjectId seatMapTemplateId) {
    commit(event, () -> events.updateSeatMapTemplateIfUnchanged(event, seatMapTemplateId));
  }

  /** Replaces the event's own general admission zones. */
  public void updateCustomZones(Event event, List<Event.CustomZone> customZones) {
    commit(event, () -> events.updateCustomZonesIfUnchanged(event, customZones));
  }

  /** Replaces the ticket types and recomputes the lowest and highest price of the event. */
  public void updateTicketClasses(Event event, List<Event.TicketClass> ticketClasses) {
    long min = ticketClasses.stream().mapToLong(Event.TicketClass::getPrice).min().orElse(0L);
    long max = ticketClasses.stream().mapToLong(Event.TicketClass::getPrice).max().orElse(0L);
    commit(event, () -> events.updateTicketClassesIfUnchanged(event, ticketClasses, min, max));
  }

  /**
   * Replaces the buyer-facing sales controls and the event sale window, together with the ticket
   * types that carry that window (null leaves them untouched).
   */
  public void updateSalesPolicy(
      Event event,
      Event.SalesPolicy salesPolicy,
      Instant saleStartAt,
      Instant saleEndAt,
      List<Event.TicketClass> ticketClasses) {
    commit(
        event,
        () ->
            events.updateSalesPolicyIfUnchanged(
                event, salesPolicy, saleStartAt, saleEndAt, ticketClasses));
  }

  /** Replaces the buyer cancellation policy. */
  public void updateRefundPolicy(Event event, Event.RefundPolicy refundPolicy) {
    commit(event, () -> events.updateRefundPolicyIfUnchanged(event, refundPolicy));
  }

  /** Bumps the revision after a change to a child document such as a session. */
  public void touch(Event event) {
    commit(event, () -> events.touchIfUnchanged(event));
  }

  private void commit(Event event, BooleanSupplier write) {
    try {
      if (!write.getAsBoolean()) {
        throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
      }
    } catch (TransientDataAccessException exception) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }
    publicCache.evictDetail(event.getSlug());
    eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(event.getId()));
  }
}
