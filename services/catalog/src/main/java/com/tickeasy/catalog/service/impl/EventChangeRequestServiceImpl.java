package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.EventChangeApprovedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminChangeRequestListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveChangeRequest;
import com.tickeasy.catalog.model.dto.event.CreateEventChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.dto.event.RejectChangeRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventChangeRequestRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.EventChangeRequestService;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.validation.Patterns;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class EventChangeRequestServiceImpl implements EventChangeRequestService {

  private static final String EVENT_CHANGE_APPROVED_TYPE = "EVENT_CHANGE_APPROVED";
  private static final int DEFAULT_PAGE_SIZE = 20;

  private final EventAccessLoader eventAccessLoader;
  private final EventChangeRequestRepository eventChangeRequestRepository;
  private final CategoryRepository categoryRepository;
  private final EventSessionRepository eventSessionRepository;
  private final MongoTemplate mongoTemplate;
  private final MongoOutboxWriter mongoOutboxWriter;
  private final AfterCommitExecutor afterCommitExecutor;
  private final PublicEventCache publicEventCache;
  private final ApplicationEventPublisher eventPublisher;
  private final LocalizedTextMapper localizedTextMapper;
  private final EventMapper eventMapper;
  private final ObjectMapper objectMapper;

  @Override
  public EventChangeRequestResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateEventChangeRequest request) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);

    if (event.getStatus() != EventStatus.APPROVED && event.getStatus() != EventStatus.PUBLISHED) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATUS_NOT_EDITABLE);
    }

    boolean hasPendingOrInReview =
        eventChangeRequestRepository.existsByEventIdAndStatusIn(
            eventId,
            List.of(EventChangeRequest.Status.PENDING, EventChangeRequest.Status.IN_REVIEW));
    if (hasPendingOrInReview) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_ALREADY_PENDING);
    }

    Map<String, EventChangeRequest.FieldDiff> requestedChanges = new LinkedHashMap<>();

    if (request.getName() != null) {
      Category.LocalizedString newName = localizedTextMapper.toEntity(request.getName());
      if (isLocalizedDifferent(event.getName(), newName)) {
        requestedChanges.put("name", new EventChangeRequest.FieldDiff(event.getName(), newName));
      }
    }

    if (request.getCategoryId() != null) {
      ObjectId categoryObjectId = parseObjectId(request.getCategoryId());
      Category category =
          categoryRepository
              .findByIdAndIsActiveTrue(categoryObjectId)
              .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CATEGORY_INVALID));

      String oldCategoryId =
          event.getCategoryId() == null ? null : event.getCategoryId().toHexString();
      String newCategoryId = category.getId().toHexString();
      if (!Objects.equals(oldCategoryId, newCategoryId)) {
        requestedChanges.put(
            "categoryId", new EventChangeRequest.FieldDiff(oldCategoryId, newCategoryId));
      }
    }

    if (request.getVenue() != null) {
      Event.Venue newVenue = eventMapper.toVenue(request.getVenue());
      if (isVenueDifferent(event.getVenue(), newVenue)) {
        requestedChanges.put("venue", new EventChangeRequest.FieldDiff(event.getVenue(), newVenue));
      }
    }

    if (request.getSaleStartAt() != null || request.getSaleEndAt() != null) {
      Instant effectiveSaleStartAt =
          request.getSaleStartAt() != null ? request.getSaleStartAt() : event.getSaleStartAt();
      Instant effectiveSaleEndAt =
          request.getSaleEndAt() != null ? request.getSaleEndAt() : event.getSaleEndAt();

      if (effectiveSaleStartAt == null
          || effectiveSaleEndAt == null
          || !effectiveSaleEndAt.isAfter(effectiveSaleStartAt)) {
        throw new EventException(ErrorCode.CATALOG_EVENT_SALE_WINDOW_REQUIRED);
      }

      if (request.getSaleStartAt() != null
          && !Objects.equals(event.getSaleStartAt(), request.getSaleStartAt())) {
        requestedChanges.put(
            "saleStartAt",
            new EventChangeRequest.FieldDiff(event.getSaleStartAt(), request.getSaleStartAt()));
      }
      if (request.getSaleEndAt() != null
          && !Objects.equals(event.getSaleEndAt(), request.getSaleEndAt())) {
        requestedChanges.put(
            "saleEndAt",
            new EventChangeRequest.FieldDiff(event.getSaleEndAt(), request.getSaleEndAt()));
      }
    }

    if (request.getSessions() != null && !request.getSessions().isEmpty()) {
      List<CreateEventChangeRequest.SessionChangeItem> oldSessions = new ArrayList<>();
      List<CreateEventChangeRequest.SessionChangeItem> newSessions = new ArrayList<>();
      boolean sessionsChanged = false;

      for (CreateEventChangeRequest.SessionChangeItem item : request.getSessions()) {
        if (!item.getEndsAt().isAfter(item.getStartsAt())) {
          throw new EventException(ErrorCode.CATALOG_SESSION_END_BEFORE_START);
        }

        String sessionId = parseSessionId(item.getSessionId());
        EventSession existingSession =
            eventSessionRepository
                .findByIdAndEventIdAndDeletedAtIsNull(sessionId, event.getId())
                .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SESSION_NOT_FOUND));

        Instant checkinOpens =
            item.getCheckinOpensAt() != null
                ? item.getCheckinOpensAt()
                : existingSession.getCheckinOpensAt();
        Instant checkinCloses =
            item.getCheckinClosesAt() != null
                ? item.getCheckinClosesAt()
                : existingSession.getCheckinClosesAt();

        if (checkinOpens != null && checkinCloses != null && !checkinCloses.isAfter(checkinOpens)) {
          throw new EventException(ErrorCode.CATALOG_SESSION_CHECKIN_WINDOW_INVALID);
        }

        CreateEventChangeRequest.SessionChangeItem oldItem =
            CreateEventChangeRequest.SessionChangeItem.builder()
                .sessionId(existingSession.getId())
                .startsAt(existingSession.getStartsAt())
                .endsAt(existingSession.getEndsAt())
                .checkinOpensAt(existingSession.getCheckinOpensAt())
                .checkinClosesAt(existingSession.getCheckinClosesAt())
                .build();

        CreateEventChangeRequest.SessionChangeItem newItem =
            CreateEventChangeRequest.SessionChangeItem.builder()
                .sessionId(item.getSessionId())
                .startsAt(item.getStartsAt())
                .endsAt(item.getEndsAt())
                .checkinOpensAt(checkinOpens)
                .checkinClosesAt(checkinCloses)
                .build();

        oldSessions.add(oldItem);
        newSessions.add(newItem);

        if (!Objects.equals(oldItem.getStartsAt(), newItem.getStartsAt())
            || !Objects.equals(oldItem.getEndsAt(), newItem.getEndsAt())
            || !Objects.equals(oldItem.getCheckinOpensAt(), newItem.getCheckinOpensAt())
            || !Objects.equals(oldItem.getCheckinClosesAt(), newItem.getCheckinClosesAt())) {
          sessionsChanged = true;
        }
      }

      if (sessionsChanged) {
        requestedChanges.put(
            "sessions", new EventChangeRequest.FieldDiff(oldSessions, newSessions));
      }
    }

    if (requestedChanges.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_EMPTY_DIFF);
    }

    Instant now = Instant.now();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .eventId(event.getId())
            .orgId(organizationId)
            .status(EventChangeRequest.Status.PENDING)
            .requestedChanges(requestedChanges)
            .reason(request.getReason().trim())
            .submittedBy(actorId)
            .submittedAt(now)
            .revision(0L)
            .build();

    EventChangeRequest saved = eventChangeRequestRepository.save(cr);
    return EventChangeRequestResponse.fromEntity(saved);
  }

  @Override
  public List<EventChangeRequestResponse> listForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, false);
    return eventChangeRequestRepository.findByEventIdOrderBySubmittedAtDesc(event.getId()).stream()
        .map(EventChangeRequestResponse::fromEntity)
        .toList();
  }

  @Override
  public EventChangeRequestResponse getDetailForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId, String requestId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, false);
    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findByIdAndEventId(objectId, event.getId())
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    return EventChangeRequestResponse.fromEntity(cr);
  }

  @Override
  public EventChangeRequestResponse cancel(
      UUID organizationId, UUID actorId, UUID eventId, String requestId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);
    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findByIdAndEventId(objectId, event.getId())
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    if (cr.getStatus() != EventChangeRequest.Status.PENDING) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
    }

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(cr.getId())
                .and("status")
                .is(EventChangeRequest.Status.PENDING)
                .and("revision")
                .is(cr.getRevision()));

    Update update =
        new Update().set("status", EventChangeRequest.Status.CANCELLED).inc("revision", 1L);

    EventChangeRequest updated =
        mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().returnNew(true),
            EventChangeRequest.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
    }

    return EventChangeRequestResponse.fromEntity(updated);
  }

  @Override
  public PageResponse<EventChangeRequestResponse> listForAdmin(
      UUID adminId, AdminChangeRequestListQuery query) {
    Criteria criteria = new Criteria();

    if (query.getStatus() != null) {
      criteria.and("status").is(query.getStatus());
    }
    if (query.getEventId() != null) {
      criteria.and("eventId").is(query.getEventId());
    }
    if (Boolean.TRUE.equals(query.getAssignedToMe())) {
      criteria.and("assignedAdminId").is(adminId);
    }

    int page = Math.max(0, query.getPage());
    int size = query.getSize() < 1 ? DEFAULT_PAGE_SIZE : query.getSize();
    Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "submittedAt"));

    Query findQuery = Query.query(criteria).with(pageable);
    List<EventChangeRequest> list = mongoTemplate.find(findQuery, EventChangeRequest.class);
    long total = mongoTemplate.count(Query.query(criteria), EventChangeRequest.class);

    List<EventChangeRequestResponse> content =
        list.stream().map(EventChangeRequestResponse::fromEntity).toList();

    return PageResponse.of(content, page, size, total);
  }

  @Override
  public EventChangeRequestResponse getDetailForAdmin(String requestId) {
    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findById(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    return EventChangeRequestResponse.fromEntity(cr);
  }

  @Override
  public EventChangeRequestResponse claim(UUID adminId, String requestId) {
    ObjectId objectId = parseObjectId(requestId);
    Instant now = Instant.now();

    Query query =
        Query.query(
            Criteria.where("_id").is(objectId).and("status").is(EventChangeRequest.Status.PENDING));

    Update update =
        new Update()
            .set("status", EventChangeRequest.Status.IN_REVIEW)
            .set("assignedAdminId", adminId)
            .set("claimedAt", now)
            .inc("revision", 1L);

    EventChangeRequest updated =
        mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().returnNew(true),
            EventChangeRequest.class);

    if (updated == null) {
      EventChangeRequest cr =
          eventChangeRequestRepository
              .findById(objectId)
              .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

      if (cr.getStatus() == EventChangeRequest.Status.IN_REVIEW) {
        throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_ALREADY_CLAIMED);
      }
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
    }

    return EventChangeRequestResponse.fromEntity(updated);
  }

  @Override
  public EventChangeRequestResponse release(UUID adminId, String requestId) {
    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findById(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    validateAssignedAdmin(cr, adminId);

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(cr.getId())
                .and("status")
                .is(EventChangeRequest.Status.IN_REVIEW)
                .and("assignedAdminId")
                .is(adminId)
                .and("revision")
                .is(cr.getRevision()));

    Update update =
        new Update()
            .set("status", EventChangeRequest.Status.PENDING)
            .set("assignedAdminId", null)
            .set("claimedAt", null)
            .inc("revision", 1L);

    EventChangeRequest updated =
        mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().returnNew(true),
            EventChangeRequest.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    return EventChangeRequestResponse.fromEntity(updated);
  }

  @Override
  @Transactional
  public EventChangeRequestResponse approve(
      UUID adminId, String requestId, ApproveChangeRequest request) {
    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findById(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    validateAssignedAdmin(cr, adminId);

    Event event =
        mongoTemplate.findOne(
            Query.query(Criteria.where("_id").is(cr.getEventId()).and("deletedAt").is(null)),
            Event.class);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    Instant now = Instant.now();
    Update eventUpdate = new Update().set("updatedAt", now).inc("revision", 1L);
    List<String> changedFields = new ArrayList<>();

    Map<String, EventChangeRequest.FieldDiff> requestedChanges = cr.getRequestedChanges();
    if (requestedChanges != null) {
      if (requestedChanges.containsKey("name")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("name");
        Category.LocalizedString newName = toLocalizedString(diff.getNewValue());
        eventUpdate.set("name", newName);
        changedFields.add("name");
      }

      if (requestedChanges.containsKey("categoryId")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("categoryId");
        ObjectId newCatId = parseObjectId(diff.getNewValue().toString());
        eventUpdate.set("categoryId", newCatId);
        changedFields.add("categoryId");
      }

      if (requestedChanges.containsKey("venue")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("venue");
        Event.Venue newVenue = toVenue(diff.getNewValue());
        eventUpdate.set("venue", newVenue);
        changedFields.add("venue");
      }

      if (requestedChanges.containsKey("saleStartAt")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("saleStartAt");
        Instant newStart = toInstant(diff.getNewValue());
        eventUpdate.set("saleStartAt", newStart);
        changedFields.add("saleStartAt");
      }

      if (requestedChanges.containsKey("saleEndAt")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("saleEndAt");
        Instant newEnd = toInstant(diff.getNewValue());
        eventUpdate.set("saleEndAt", newEnd);
        changedFields.add("saleEndAt");
      }

      if (requestedChanges.containsKey("saleStartAt")
          || requestedChanges.containsKey("saleEndAt")) {
        Instant start =
            requestedChanges.containsKey("saleStartAt")
                ? toInstant(requestedChanges.get("saleStartAt").getNewValue())
                : event.getSaleStartAt();
        Instant end =
            requestedChanges.containsKey("saleEndAt")
                ? toInstant(requestedChanges.get("saleEndAt").getNewValue())
                : event.getSaleEndAt();
        List<Event.TicketClass> classes =
            TicketTypeRules.withSaleWindow(event.getTicketClasses(), start, end);
        if (classes != null) {
          eventUpdate.set("ticketClasses", classes);
        }
      }

      if (requestedChanges.containsKey("sessions")) {
        EventChangeRequest.FieldDiff diff = requestedChanges.get("sessions");
        List<CreateEventChangeRequest.SessionChangeItem> sessionItems =
            toSessionChangeItemList(diff.getNewValue());

        for (CreateEventChangeRequest.SessionChangeItem item : sessionItems) {
          ObjectId sId = parseObjectId(item.getSessionId());
          Query sessionQuery =
              Query.query(
                  Criteria.where("_id")
                      .is(sId)
                      .and("eventId")
                      .is(event.getId())
                      .and("deletedAt")
                      .is(null));
          Update sessionUpdate =
              new Update()
                  .set("startsAt", item.getStartsAt())
                  .set("endsAt", item.getEndsAt())
                  .set("checkinOpensAt", item.getCheckinOpensAt())
                  .set("checkinClosesAt", item.getCheckinClosesAt())
                  .set("updatedAt", now);
          mongoTemplate.updateFirst(sessionQuery, sessionUpdate, EventSession.class);
        }
        changedFields.add("sessions");
      }
    }

    Query eventQuery =
        Query.query(
            Criteria.where("_id")
                .is(event.getId())
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision()));

    Event updatedEvent =
        mongoTemplate.findAndModify(
            eventQuery, eventUpdate, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updatedEvent == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    String reviewNote =
        (request != null && request.getReviewNote() != null)
            ? request.getReviewNote().trim()
            : null;

    Query crQuery =
        Query.query(
            Criteria.where("_id")
                .is(cr.getId())
                .and("status")
                .is(EventChangeRequest.Status.IN_REVIEW)
                .and("revision")
                .is(cr.getRevision()));

    Update crUpdate =
        new Update()
            .set("status", EventChangeRequest.Status.APPROVED)
            .set("reviewedBy", adminId)
            .set("reviewedAt", now)
            .set("reviewNote", reviewNote)
            .inc("revision", 1L);

    EventChangeRequest updatedCr =
        mongoTemplate.findAndModify(
            crQuery,
            crUpdate,
            FindAndModifyOptions.options().returnNew(true),
            EventChangeRequest.class);

    if (updatedCr == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    List<EventSession> currentSessions =
        eventSessionRepository.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
            updatedEvent.getId());
    List<EventChangeApprovedPayload.SessionChangeInfo> sessionChangeInfos =
        currentSessions.stream()
            .map(
                s ->
                    new EventChangeApprovedPayload.SessionChangeInfo(
                        s.getId(),
                        s.getSessionNo(),
                        s.getStartsAt(),
                        s.getEndsAt(),
                        s.getCheckinOpensAt(),
                        s.getCheckinClosesAt()))
            .toList();

    EventChangeApprovedPayload payload =
        new EventChangeApprovedPayload(
            updatedEvent.getId(),
            updatedEvent.getOrgId(),
            updatedCr.getId().toHexString(),
            adminId,
            now,
            changedFields,
            updatedEvent.getSaleStartAt(),
            updatedEvent.getSaleEndAt(),
            sessionChangeInfos);

    mongoOutboxWriter.enqueue(updatedEvent.getId(), EVENT_CHANGE_APPROVED_TYPE, payload);

    afterCommitExecutor.executeAfterCommit(
        () -> {
          publicEventCache.evictDetail(updatedEvent.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(updatedEvent.getId()));
        });

    return EventChangeRequestResponse.fromEntity(updatedCr);
  }

  @Override
  public EventChangeRequestResponse reject(
      UUID adminId, String requestId, RejectChangeRequest request) {
    if (request == null || request.getReason() == null || request.getReason().trim().isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_REJECTION_REASON_REQUIRED);
    }

    ObjectId objectId = parseObjectId(requestId);
    EventChangeRequest cr =
        eventChangeRequestRepository
            .findById(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND));

    validateAssignedAdmin(cr, adminId);

    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(cr.getId())
                .and("status")
                .is(EventChangeRequest.Status.IN_REVIEW)
                .and("revision")
                .is(cr.getRevision()));

    Update update =
        new Update()
            .set("status", EventChangeRequest.Status.REJECTED)
            .set("reviewedBy", adminId)
            .set("reviewedAt", now)
            .set("reviewNote", request.getReason().trim())
            .inc("revision", 1L);

    EventChangeRequest updated =
        mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().returnNew(true),
            EventChangeRequest.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    return EventChangeRequestResponse.fromEntity(updated);
  }

  private void validateAssignedAdmin(EventChangeRequest cr, UUID adminId) {
    if (cr.getStatus() == EventChangeRequest.Status.PENDING) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU);
    }
    if (cr.getStatus() != EventChangeRequest.Status.IN_REVIEW) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
    }
    if (cr.getAssignedAdminId() == null || !adminId.equals(cr.getAssignedAdminId())) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU);
    }
  }

  private String parseSessionId(String id) {
    if (id == null || !id.matches(Patterns.UUID)) {
      throw new EventException(ErrorCode.CATALOG_SESSION_ID_INVALID);
    }
    return id.toLowerCase(Locale.ROOT);
  }

  private ObjectId parseObjectId(String id) {
    try {
      return new ObjectId(id);
    } catch (IllegalArgumentException ex) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_ID_INVALID);
    }
  }

  private boolean isLocalizedDifferent(Category.LocalizedString a, Category.LocalizedString b) {
    if (a == null && b == null) {
      return false;
    }
    if (a == null || b == null) {
      return true;
    }
    return !Objects.equals(a.getVi(), b.getVi()) || !Objects.equals(a.getEn(), b.getEn());
  }

  private boolean isCityDifferent(Event.City a, Event.City b) {
    if (a == null && b == null) {
      return false;
    }
    if (a == null || b == null) {
      return true;
    }
    if (!Objects.equals(a.getCode(), b.getCode())) {
      return true;
    }
    return isLocalizedDifferent(a.getName(), b.getName());
  }

  private boolean isLocationDifferent(Event.GeoPoint a, Event.GeoPoint b) {
    if (a == null && b == null) {
      return false;
    }
    if (a == null || b == null) {
      return true;
    }
    if (!Objects.equals(a.getType(), b.getType())) {
      return true;
    }
    return !Objects.equals(a.getCoordinates(), b.getCoordinates());
  }

  private boolean isVenueDifferent(Event.Venue oldVenue, Event.Venue newVenue) {
    if (oldVenue == null && newVenue == null) {
      return false;
    }
    if (oldVenue == null || newVenue == null) {
      return true;
    }
    if (!Objects.equals(oldVenue.getMaxCapacity(), newVenue.getMaxCapacity())) {
      return true;
    }
    if (isLocalizedDifferent(oldVenue.getName(), newVenue.getName())) {
      return true;
    }
    if (isLocalizedDifferent(oldVenue.getAddress(), newVenue.getAddress())) {
      return true;
    }
    if (isCityDifferent(oldVenue.getCity(), newVenue.getCity())) {
      return true;
    }
    return isLocationDifferent(oldVenue.getLocation(), newVenue.getLocation());
  }

  private Category.LocalizedString toLocalizedString(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof Category.LocalizedString localized) {
      return localized;
    }
    return objectMapper.convertValue(value, Category.LocalizedString.class);
  }

  private Event.Venue toVenue(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof Event.Venue venue) {
      return venue;
    }
    return objectMapper.convertValue(value, Event.Venue.class);
  }

  private Instant toInstant(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof Instant instant) {
      return instant;
    }
    if (value instanceof Date date) {
      return date.toInstant();
    }
    return Instant.parse(value.toString());
  }

  private List<CreateEventChangeRequest.SessionChangeItem> toSessionChangeItemList(Object value) {
    if (value == null) {
      return List.of();
    }
    if (value instanceof List<?> list) {
      return list.stream()
          .map(
              item -> {
                if (item instanceof CreateEventChangeRequest.SessionChangeItem sItem) {
                  return sItem;
                }
                return objectMapper.convertValue(
                    item, CreateEventChangeRequest.SessionChangeItem.class);
              })
          .toList();
    }
    return List.of();
  }
}
