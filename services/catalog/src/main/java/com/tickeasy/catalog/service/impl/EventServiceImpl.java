package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSummaryResponse;
import com.tickeasy.catalog.model.dto.event.ListEventsRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import com.tickeasy.catalog.service.EventService;
import com.tickeasy.catalog.service.OrganizationSuspensionService;
import com.tickeasy.catalog.service.support.SlugGenerator;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

/** Reads and creates the events of one organization. */
@Service
@RequiredArgsConstructor
public class EventServiceImpl implements EventService {
  private static final Sort NEWEST_FIRST =
      Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

  private final EventRepository events;
  private final EventSessionRepository sessions;
  private final CategoryRepository categories;
  private final OrganizationAccessGuard guard;
  private final OrganizationEventAccessAdapter identity;
  private final EventMapper mapper;
  private final SlugGenerator slugs;
  private final OrganizationSuspensionService suspensionService;

  @Override
  public PageResponse<EventSummaryResponse> list(
      UUID organizationId, UUID actorId, ListEventsRequest request) {
    guard.requireMember(organizationId, actorId);
    Pageable pageable = PageRequest.of(request.getPage(), request.getSize(), NEWEST_FIRST);
    Page<Event> page =
        request.getStatus() == null
            ? events.findByOrgIdAndDeletedAtIsNull(organizationId, pageable)
            : events.findByOrgIdAndStatusAndDeletedAtIsNull(
                organizationId, EventStatus.valueOf(request.getStatus()), pageable);
    Map<UUID, List<EventSession>> sessionsByEvent =
        sessions.findByEventIdIn(page.getContent().stream().map(Event::getId).toList()).stream()
            .filter(session -> session.getDeletedAt() == null)
            .collect(Collectors.groupingBy(EventSession::getEventId));
    List<EventSummaryResponse> content =
        page.getContent().stream()
            .map(
                event ->
                    mapper.toSummary(event, sessionsByEvent.getOrDefault(event.getId(), List.of())))
            .toList();
    return PageResponse.of(content, request.getPage(), request.getSize(), page.getTotalElements());
  }

  @Override
  public EventResponse create(UUID organizationId, UUID actorId, CreateEventRequest request) {
    guard.requireWriter(organizationId, actorId);
    suspensionService.requireNotSuspended(organizationId);
    ObjectId categoryId = new ObjectId(request.getCategoryId());
    categories
        .findById(categoryId)
        .filter(Category::isActive)
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CATEGORY_INVALID));
    UUID id = UUID.randomUUID();
    Event event =
        mapper.toNewEvent(
            id,
            organizationId,
            actorId,
            slugs.generate(slugSource(request), id),
            categoryId,
            request);
    // Register first: an ambiguous RPC outcome cannot expose an inaccessible Catalog draft.
    // A failed insert can leave a harmless assignment to a non-existent UUID.
    identity.registerCreatedEvent(organizationId, actorId, id);
    return mapper.toResponse(events.insert(event));
  }

  @Override
  public EventResponse get(UUID organizationId, UUID actorId, UUID eventId) {
    Access access = guard.requireMember(organizationId, actorId);
    Event event =
        events
            .findByIdAndOrgIdAndDeletedAtIsNull(eventId, organizationId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
    guard.requireEventAccess(access, event.getId(), false);
    return mapper.toResponse(event);
  }

  /** The slug follows the language the organizer writes in, falling back to the other one. */
  private static String slugSource(CreateEventRequest request) {
    String vi = request.getName().getVi();
    String en = request.getName().getEn();
    boolean english = "en".equals(request.getContentLocale());
    String primary = english ? en : vi;
    return primary != null && !primary.isBlank() ? primary : english ? vi : en;
  }
}
