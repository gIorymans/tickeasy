package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.exception.FeaturedEventException;
import com.tickeasy.catalog.grpc.OrganizationDirectoryAdapter;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventOrderRequest;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.FeaturedEvent;
import com.tickeasy.catalog.model.mapper.FeaturedEventMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.FeaturedEventRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.FeaturedEventService;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Featured events live in {@code featured_events} (order and audit) and are mirrored by {@code
 * events.isFeatured}, which the public search projection reads; both change in one MongoDB
 * transaction. Placement is not event content, so the event revision is left untouched.
 */
@Service
@Slf4j
public class FeaturedEventServiceImpl implements FeaturedEventService {
  private final FeaturedEventRepository featuredEvents;
  private final EventRepository events;
  private final EventSessionRepository sessions;
  private final OrganizationDirectoryAdapter organizations;
  private final FeaturedEventMapper mapper;
  private final PublicEventCache publicCache;
  private final ApplicationEventPublisher eventPublisher;
  private final TransactionTemplate transaction;

  /** Wires the repositories and a transaction template on the Catalog transaction manager. */
  public FeaturedEventServiceImpl(
      FeaturedEventRepository featuredEvents,
      EventRepository events,
      EventSessionRepository sessions,
      OrganizationDirectoryAdapter organizations,
      FeaturedEventMapper mapper,
      PublicEventCache publicCache,
      ApplicationEventPublisher eventPublisher,
      @Qualifier("catalogTransactionManager") MongoTransactionManager transactionManager) {
    this.featuredEvents = featuredEvents;
    this.events = events;
    this.sessions = sessions;
    this.organizations = organizations;
    this.mapper = mapper;
    this.publicCache = publicCache;
    this.eventPublisher = eventPublisher;
    this.transaction = new TransactionTemplate(transactionManager);
  }

  @Override
  public List<FeaturedEventResponse> list() {
    return toResponses(featuredEvents.findAllByOrderByDisplayOrderAsc());
  }

  @Override
  public FeaturedEventResponse add(UUID eventId, UUID adminId) {
    FeaturedEvent saved = write(() -> pin(eventId, adminId));
    return toResponses(List.of(saved)).getFirst();
  }

  @Override
  public void remove(UUID eventId) {
    write(() -> unpin(eventId));
  }

  @Override
  public List<FeaturedEventResponse> reorder(FeaturedEventOrderRequest request) {
    List<UUID> wanted = request.getEventIds().stream().map(UUID::fromString).toList();
    List<FeaturedEvent> ordered = write(() -> applyOrder(wanted));
    return toResponses(ordered);
  }

  private FeaturedEvent pin(UUID eventId, UUID adminId) {
    Event event = findUndeleted(eventId);
    if (event.getStatus() != EventStatus.PUBLISHED) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_NOT_PUBLISHED);
    }
    if (featuredEvents.existsByEventId(eventId)) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_ALREADY_EXISTS);
    }
    Optional<FeaturedEvent> last = featuredEvents.findFirstByOrderByDisplayOrderDesc();
    int lastOrder = last.map(FeaturedEvent::getDisplayOrder).orElse(0);
    FeaturedEvent featured = new FeaturedEvent();
    featured.setEventId(eventId);
    featured.setDisplayOrder(lastOrder + 1);
    featured.setFeaturedAt(Instant.now());
    featured.setFeaturedBy(adminId);
    FeaturedEvent saved = featuredEvents.insert(featured);
    // The status was read above; a cancellation committed since then must not be pinned.
    if (!events.markFeaturedIfPublished(eventId)) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE);
    }
    publicCache.evictDetail(event.getSlug());
    eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(eventId));
    return saved;
  }

  private Void unpin(UUID eventId) {
    Event event = findUndeleted(eventId);
    long removed = featuredEvents.deleteByEventId(eventId);
    if (removed == 0) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_NOT_FOUND);
    }
    events.unmarkFeatured(eventId);
    publicCache.evictDetail(event.getSlug());
    eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(eventId));
    return null;
  }

  private List<FeaturedEvent> applyOrder(List<UUID> wanted) {
    List<FeaturedEvent> existing = featuredEvents.findAll();
    Set<UUID> existingIds = new HashSet<>();
    Map<UUID, FeaturedEvent> byEventId = new HashMap<>();
    for (FeaturedEvent featured : existing) {
      existingIds.add(featured.getEventId());
      byEventId.put(featured.getEventId(), featured);
    }
    if (!existingIds.equals(new HashSet<>(wanted))) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_ORDER_MISMATCH);
    }
    List<FeaturedEvent> ordered = new ArrayList<>();
    for (int index = 0; index < wanted.size(); index++) {
      FeaturedEvent featured = byEventId.get(wanted.get(index));
      featured.setDisplayOrder(index + 1);
      ordered.add(featured);
    }
    return featuredEvents.saveAll(ordered);
  }

  private Event findUndeleted(UUID eventId) {
    Optional<Event> found = events.findById(eventId);
    if (found.isEmpty() || found.get().getDeletedAt() != null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }
    return found.get();
  }

  /** Runs one write in a transaction, translating a lost race into a featured-event error. */
  private <T> T write(Supplier<T> work) {
    try {
      return transaction.execute(status -> work.get());
    } catch (DuplicateKeyException exception) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_ALREADY_EXISTS);
    } catch (TransientDataAccessException exception) {
      throw new FeaturedEventException(ErrorCode.CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE);
    }
  }

  /**
   * Joins placements with their events, nearest upcoming sessions and organization names, keeping
   * the placement order. Uses one query per source and one batched Identity call.
   */
  private List<FeaturedEventResponse> toResponses(List<FeaturedEvent> placements) {
    if (placements.isEmpty()) {
      return List.of();
    }
    List<UUID> eventIds = placements.stream().map(FeaturedEvent::getEventId).toList();
    Map<UUID, Event> eventsById = new HashMap<>();
    for (Event event : events.findAllById(eventIds)) {
      eventsById.put(event.getId(), event);
    }
    Map<UUID, Instant> nextSessions = nextSessionStarts(eventIds, Instant.now());
    List<UUID> orgIds =
        eventsById.values().stream().map(Event::getOrgId).filter(Objects::nonNull).toList();
    Map<UUID, String> orgNames = organizations.findDisplayNames(orgIds);

    List<FeaturedEventResponse> responses = new ArrayList<>();
    for (FeaturedEvent placement : placements) {
      Event event = eventsById.get(placement.getEventId());
      if (event == null) {
        log.warn("Featured event {} has no event document", placement.getEventId());
        continue;
      }
      String orgName = event.getOrgId() == null ? null : orgNames.get(event.getOrgId());
      Instant next = nextSessions.get(event.getId());
      responses.add(mapper.toResponse(placement, event, orgName, next));
    }
    return responses;
  }

  private Map<UUID, Instant> nextSessionStarts(List<UUID> eventIds, Instant now) {
    Map<UUID, Instant> next = new HashMap<>();
    for (EventSession session : sessions.findByEventIdIn(eventIds)) {
      boolean usable =
          session.getDeletedAt() == null
              && session.getStatus() != EventSessionStatus.CANCELLED
              && session.getStartsAt() != null
              && !session.getStartsAt().isBefore(now);
      if (!usable) {
        continue;
      }
      Instant current = next.get(session.getEventId());
      if (current == null || session.getStartsAt().isBefore(current)) {
        next.put(session.getEventId(), session.getStartsAt());
      }
    }
    return next;
  }
}
