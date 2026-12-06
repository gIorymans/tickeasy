package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.event.payload.EventChangeApprovedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminChangeRequestListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveChangeRequest;
import com.tickeasy.catalog.model.dto.event.CreateEventChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.dto.event.EventCityRequest;
import com.tickeasy.catalog.model.dto.event.EventVenueRequest;
import com.tickeasy.catalog.model.dto.event.GeoPointRequest;
import com.tickeasy.catalog.model.dto.event.LocalizedTextRequest;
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
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.support.PersistenceExceptionTranslator;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.UpdateDefinition;

public class EventChangeRequestServiceImplTest {

  private static final UUID EVENT_ID = UUID.randomUUID();
  private static final UUID ORG_ID = UUID.randomUUID();
  private static final UUID ACTOR_ID = UUID.randomUUID();
  private static final UUID ADMIN_ID = UUID.randomUUID();
  private static final UUID OTHER_ADMIN_ID = UUID.randomUUID();
  private static final Instant NOW = Instant.parse("2026-06-01T10:00:00Z");

  private FakeMongoTemplate mongoTemplate;
  private FakeEventChangeRequestRepository fakeChangeRequestRepo;
  private FakeCategoryRepository fakeCategoryRepo;
  private FakeEventSessionRepository fakeSessionRepo;
  private FakeMongoOutboxWriter fakeOutboxWriter;
  private FakePublicEventCache fakePublicCache;
  private EventAccessLoader fakeAccessLoader;
  private LocalizedTextMapper localizedTextMapper;
  private EventMapper eventMapper;
  private ObjectMapper objectMapper;

  private Event currentEvent;
  private EventChangeRequestServiceImpl service;

  @BeforeEach
  void setUp() {
    mongoTemplate = new FakeMongoTemplate();
    fakeChangeRequestRepo = new FakeEventChangeRequestRepository();
    fakeCategoryRepo = new FakeCategoryRepository();
    fakeSessionRepo = new FakeEventSessionRepository();
    fakeOutboxWriter = new FakeMongoOutboxWriter();
    fakePublicCache = new FakePublicEventCache();
    AfterCommitExecutor afterCommitExecutor = new AfterCommitExecutor();

    localizedTextMapper = new LocalizedTextMapper();
    eventMapper = new EventMapper(localizedTextMapper);
    objectMapper = new ObjectMapper();
    objectMapper.registerModule(new JavaTimeModule());

    fakeAccessLoader =
        new EventAccessLoader(null, null) {
          @Override
          public Event loadForManager(UUID organizationId, UUID actorId, UUID eventId) {
            if (currentEvent == null || !currentEvent.getOrgId().equals(organizationId)) {
              throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
            }
            return currentEvent;
          }

          @Override
          public Event load(UUID organizationId, UUID actorId, UUID eventId, boolean write) {
            if (currentEvent == null || !currentEvent.getOrgId().equals(organizationId)) {
              throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
            }
            return currentEvent;
          }
        };

    service =
        new EventChangeRequestServiceImpl(
            fakeAccessLoader,
            fakeChangeRequestRepo.createProxy(),
            fakeCategoryRepo.createProxy(),
            fakeSessionRepo.createProxy(),
            mongoTemplate,
            fakeOutboxWriter,
            afterCommitExecutor,
            fakePublicCache,
            event -> {},
            localizedTextMapper,
            eventMapper,
            objectMapper);

    currentEvent = buildSampleApprovedEvent();
    mongoTemplate.eventToReturnOnFindOne = currentEvent;
  }

  @Test
  @DisplayName(
      "create: rejects when event is neither APPROVED nor PUBLISHED (CATALOG_EVENT_STATUS_NOT_EDITABLE)")
  void createRejectsWhenEventNotApprovedOrPublished() {
    for (EventStatus nonEditableStatus :
        List.of(
            EventStatus.DRAFT,
            EventStatus.PENDING_APPROVAL,
            EventStatus.REJECTED,
            EventStatus.CANCELLED,
            EventStatus.COMPLETED)) {
      currentEvent.setStatus(nonEditableStatus);

      CreateEventChangeRequest request =
          CreateEventChangeRequest.builder()
              .reason("Need update")
              .name(new LocalizedTextRequest("Tên mới", "New Name"))
              .build();

      assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
          .isInstanceOf(EventException.class)
          .extracting(ex -> ((EventException) ex).getErrorCode())
          .isEqualTo(ErrorCode.CATALOG_EVENT_STATUS_NOT_EDITABLE);
    }
  }

  @Test
  @DisplayName("create: rejects when another change request is already PENDING or IN_REVIEW")
  void createRejectsWhenAnotherChangeRequestIsAlreadyPendingOrInReview() {
    currentEvent.setStatus(EventStatus.APPROVED);

    EventChangeRequest existingCr =
        EventChangeRequest.builder()
            .id(new ObjectId())
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.PENDING)
            .build();
    fakeChangeRequestRepo.requests.add(existingCr);

    CreateEventChangeRequest request =
        CreateEventChangeRequest.builder()
            .reason("Need another update")
            .name(new LocalizedTextRequest("Tên khác", "Another Name"))
            .build();

    assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_ALREADY_PENDING);

    existingCr.setStatus(EventChangeRequest.Status.IN_REVIEW);
    assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_ALREADY_PENDING);
  }

  @Test
  @DisplayName("create: captures old and new values in requestedChanges map")
  void createCapturesOldAndNewValuesInFieldDiffMap() {
    currentEvent.setStatus(EventStatus.APPROVED);

    ObjectId newCategoryId = new ObjectId();
    Category category = Category.builder().id(newCategoryId).isActive(true).build();
    fakeCategoryRepo.categories.put(newCategoryId, category);

    String sessionId = UUID.randomUUID().toString();
    EventSession existingSession =
        EventSession.builder()
            .id(sessionId)
            .eventId(EVENT_ID)
            .sessionNo(1)
            .startsAt(NOW.plus(10, ChronoUnit.DAYS))
            .endsAt(NOW.plus(10, ChronoUnit.DAYS).plus(3, ChronoUnit.HOURS))
            .checkinOpensAt(NOW.plus(10, ChronoUnit.DAYS).minus(2, ChronoUnit.HOURS))
            .checkinClosesAt(NOW.plus(10, ChronoUnit.DAYS).plus(1, ChronoUnit.HOURS))
            .build();
    fakeSessionRepo.sessions.add(existingSession);

    Instant newSaleStartAt = currentEvent.getSaleStartAt().plus(1, ChronoUnit.DAYS);
    Instant newSaleEndAt = currentEvent.getSaleEndAt().plus(2, ChronoUnit.DAYS);
    Instant newSessionStart = NOW.plus(12, ChronoUnit.DAYS);
    Instant newSessionEnd = NOW.plus(12, ChronoUnit.DAYS).plus(4, ChronoUnit.HOURS);

    EventVenueRequest newVenue = new EventVenueRequest();
    newVenue.setName(new LocalizedTextRequest("Trung tâm Hội nghị Mới", "New Convention Center"));
    EventCityRequest city = new EventCityRequest();
    city.setCode("DAN");
    city.setName(new LocalizedTextRequest("Đà Nẵng", "Da Nang"));
    newVenue.setCity(city);
    newVenue.setAddress(new LocalizedTextRequest("123 Bạch Đằng", "123 Bach Dang"));
    GeoPointRequest location = new GeoPointRequest();
    location.setType("Point");
    location.setCoordinates(List.of(108.2, 16.0));
    newVenue.setLocation(location);
    newVenue.setMaxCapacity(8000);

    CreateEventChangeRequest.SessionChangeItem sessionChange =
        CreateEventChangeRequest.SessionChangeItem.builder()
            .sessionId(sessionId)
            .startsAt(newSessionStart)
            .endsAt(newSessionEnd)
            .build();

    CreateEventChangeRequest request =
        CreateEventChangeRequest.builder()
            .reason("Thay đổi địa điểm và lịch diễn do thời tiết")
            .name(new LocalizedTextRequest("Tên Sự Kiện Mới", "New Event Name"))
            .categoryId(newCategoryId.toHexString())
            .venue(newVenue)
            .saleStartAt(newSaleStartAt)
            .saleEndAt(newSaleEndAt)
            .sessions(List.of(sessionChange))
            .build();

    EventChangeRequestResponse response = service.create(ORG_ID, ACTOR_ID, EVENT_ID, request);

    assertThat(response).isNotNull();
    assertThat(response.id()).isNotNull();
    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.PENDING);
    assertThat(response.reason()).isEqualTo("Thay đổi địa điểm và lịch diễn do thời tiết");
    assertThat(response.submittedBy()).isEqualTo(ACTOR_ID);
    assertThat(response.revision()).isEqualTo(0L);

    Map<String, EventChangeRequestResponse.FieldDiffResponse> diffs = response.requestedChanges();
    assertThat(diffs)
        .containsKeys("name", "categoryId", "venue", "saleStartAt", "saleEndAt", "sessions");

    assertThat(diffs.get("categoryId").oldValue())
        .isEqualTo(currentEvent.getCategoryId().toHexString());
    assertThat(diffs.get("categoryId").newValue()).isEqualTo(newCategoryId.toHexString());

    assertThat(diffs.get("saleStartAt").oldValue()).isEqualTo(currentEvent.getSaleStartAt());
    assertThat(diffs.get("saleStartAt").newValue()).isEqualTo(newSaleStartAt);

    assertThat(diffs.get("sessions").oldValue()).isNotNull();
    assertThat(diffs.get("sessions").newValue()).isNotNull();
  }

  @Test
  @DisplayName("cancel: succeeds when PENDING and fails when IN_REVIEW")
  void cancelSucceedsWhenPendingAndFailsWhenInReview() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventChangeRequest.Status.PENDING)
            .revision(0L)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    EventChangeRequest cancelled =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventChangeRequest.Status.CANCELLED)
            .revision(1L)
            .build();
    mongoTemplate.crToReturnOnFindAndModify = cancelled;

    EventChangeRequestResponse response =
        service.cancel(ORG_ID, ACTOR_ID, EVENT_ID, crId.toHexString());

    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.CANCELLED);
    assertThat(response.revision()).isEqualTo(1L);

    cr.setStatus(EventChangeRequest.Status.IN_REVIEW);
    assertThatThrownBy(() -> service.cancel(ORG_ID, ACTOR_ID, EVENT_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);

    cr.setStatus(EventChangeRequest.Status.APPROVED);
    assertThatThrownBy(() -> service.cancel(ORG_ID, ACTOR_ID, EVENT_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
  }

  @Test
  @DisplayName(
      "adminApprove: applies diff, increments event revision, preserves locked fee, writes outbox, and evicts cache")
  void
      adminApproveAppliesDiffIncrementsEventRevisionPreservesLockedFeeWritesOutboxAndEvictsCache() {
    ObjectId crId = new ObjectId();
    String sessionId = UUID.randomUUID().toString();

    EventSession session =
        EventSession.builder()
            .id(sessionId)
            .eventId(EVENT_ID)
            .sessionNo(1)
            .startsAt(NOW.plus(10, ChronoUnit.DAYS))
            .endsAt(NOW.plus(10, ChronoUnit.DAYS).plus(3, ChronoUnit.HOURS))
            .checkinOpensAt(NOW.plus(10, ChronoUnit.DAYS).minus(2, ChronoUnit.HOURS))
            .checkinClosesAt(NOW.plus(10, ChronoUnit.DAYS).plus(1, ChronoUnit.HOURS))
            .build();
    fakeSessionRepo.sessions.add(session);

    Instant newSaleEndAt = currentEvent.getSaleEndAt().plus(5, ChronoUnit.DAYS);
    Map<String, EventChangeRequest.FieldDiff> requestedChanges = new HashMap<>();
    requestedChanges.put(
        "saleEndAt", new EventChangeRequest.FieldDiff(currentEvent.getSaleEndAt(), newSaleEndAt));

    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .requestedChanges(requestedChanges)
            .revision(1L)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    Integer initialFeeRate = currentEvent.getFeeRateBp();
    FeeSource initialFeeSource = currentEvent.getFeeSource();
    Instant initialFirstApprovedAt = currentEvent.getFirstApprovedAt();
    Instant initialFeeLockedAt = currentEvent.getFeeLockedAt();

    Event updatedEvent = buildSampleApprovedEvent();
    updatedEvent.setSaleEndAt(newSaleEndAt);
    updatedEvent.setRevision(currentEvent.getRevision() + 1);

    EventChangeRequest approvedCr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventChangeRequest.Status.APPROVED)
            .assignedAdminId(ADMIN_ID)
            .reviewedBy(ADMIN_ID)
            .reviewedAt(NOW)
            .reviewNote("Chấp thuận gia hạn mở bán.")
            .revision(2L)
            .build();

    mongoTemplate.eventToReturnOnFindAndModify = updatedEvent;
    mongoTemplate.crToReturnOnFindAndModify = approvedCr;

    ApproveChangeRequest approveRequest = new ApproveChangeRequest("Chấp thuận gia hạn mở bán.");
    EventChangeRequestResponse response =
        service.approve(ADMIN_ID, crId.toHexString(), approveRequest);

    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.APPROVED);
    assertThat(response.reviewedBy()).isEqualTo(ADMIN_ID);
    assertThat(response.reviewNote()).isEqualTo("Chấp thuận gia hạn mở bán.");
    assertThat(response.revision()).isEqualTo(2L);

    assertThat(updatedEvent.getFeeRateBp()).isEqualTo(initialFeeRate);
    assertThat(updatedEvent.getFeeSource()).isEqualTo(initialFeeSource);
    assertThat(updatedEvent.getFirstApprovedAt()).isEqualTo(initialFirstApprovedAt);
    assertThat(updatedEvent.getFeeLockedAt()).isEqualTo(initialFeeLockedAt);
    assertThat(updatedEvent.getRevision()).isEqualTo(currentEvent.getRevision() + 1);

    assertThat(fakeOutboxWriter.messages).hasSize(1);
    FakeMongoOutboxWriter.EnqueuedMessage outboxMsg = fakeOutboxWriter.messages.getFirst();
    assertThat(outboxMsg.aggregateEventId()).isEqualTo(EVENT_ID);
    assertThat(outboxMsg.eventType()).isEqualTo("EVENT_CHANGE_APPROVED");
    assertThat(outboxMsg.payload()).isInstanceOf(EventChangeApprovedPayload.class);

    EventChangeApprovedPayload payload = (EventChangeApprovedPayload) outboxMsg.payload();
    assertThat(payload.eventId()).isEqualTo(EVENT_ID);
    assertThat(payload.changeRequestId()).isEqualTo(crId.toHexString());
    assertThat(payload.reviewedBy()).isEqualTo(ADMIN_ID);
    assertThat(payload.changedFields()).containsExactly("saleEndAt");
    assertThat(payload.saleEndAt()).isEqualTo(newSaleEndAt);
    assertThat(payload.sessions()).hasSize(1);

    assertThat(fakePublicCache.evictedSlugs).contains(updatedEvent.getSlug());
  }

  @Test
  @DisplayName("create: throws CATALOG_CHANGE_REQUEST_EMPTY_DIFF when no fields differ")
  void create_whenNoChanges_shouldThrowEmptyDiff() {
    CreateEventChangeRequest request =
        CreateEventChangeRequest.builder()
            .reason("Nothing really changed")
            .saleStartAt(currentEvent.getSaleStartAt())
            .saleEndAt(currentEvent.getSaleEndAt())
            .build();

    assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_EMPTY_DIFF);
  }

  @Test
  @DisplayName("create: throws CATALOG_CATEGORY_INVALID when category does not exist")
  void create_whenCategoryNotFound_shouldThrowCategoryNotFound() {
    ObjectId nonExistentCategoryId = new ObjectId();
    CreateEventChangeRequest request =
        CreateEventChangeRequest.builder()
            .reason("Category update")
            .categoryId(nonExistentCategoryId.toHexString())
            .build();

    assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CATEGORY_INVALID);
  }

  @Test
  @DisplayName(
      "create: throws CATALOG_EVENT_SALE_WINDOW_REQUIRED when saleEndAt is before saleStartAt")
  void create_whenInvalidSaleWindow_shouldThrowSaleWindowRequired() {
    CreateEventChangeRequest request =
        CreateEventChangeRequest.builder()
            .reason("Invalid window")
            .saleStartAt(NOW.plus(5, ChronoUnit.DAYS))
            .saleEndAt(NOW.plus(2, ChronoUnit.DAYS))
            .build();

    assertThatThrownBy(() -> service.create(ORG_ID, ACTOR_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_SALE_WINDOW_REQUIRED);
  }

  @Test
  @DisplayName("claim: successfully transitions PENDING -> IN_REVIEW")
  void claim_whenPending_shouldTransitionToInReview() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.PENDING)
            .revision(0L)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    EventChangeRequest inReview =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .claimedAt(NOW)
            .revision(1L)
            .build();
    mongoTemplate.crToReturnOnFindAndModify = inReview;

    EventChangeRequestResponse response = service.claim(ADMIN_ID, crId.toHexString());

    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.IN_REVIEW);
    assertThat(response.assignedAdminId()).isEqualTo(ADMIN_ID);
    assertThat(response.revision()).isEqualTo(1L);
  }

  @Test
  @DisplayName("claim: throws CATALOG_CHANGE_REQUEST_ALREADY_CLAIMED when already IN_REVIEW")
  void claim_whenAlreadyClaimed_shouldThrowAlreadyClaimed() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(OTHER_ADMIN_ID)
            .build();
    fakeChangeRequestRepo.requests.add(cr);
    mongoTemplate.crToReturnOnFindAndModify = null;

    assertThatThrownBy(() -> service.claim(ADMIN_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_ALREADY_CLAIMED);
  }

  @Test
  @DisplayName("reject: successfully transitions IN_REVIEW -> REJECTED with mandatory reason")
  void reject_whenValidReason_shouldTransitionToRejected() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .revision(1L)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    EventChangeRequest rejected =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.REJECTED)
            .assignedAdminId(ADMIN_ID)
            .reviewedBy(ADMIN_ID)
            .reviewedAt(NOW)
            .reviewNote("Lý do không đáp ứng quy chuẩn.")
            .revision(2L)
            .build();
    mongoTemplate.crToReturnOnFindAndModify = rejected;

    RejectChangeRequest request = new RejectChangeRequest("Lý do không đáp ứng quy chuẩn.");
    EventChangeRequestResponse response = service.reject(ADMIN_ID, crId.toHexString(), request);

    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.REJECTED);
    assertThat(response.reviewedBy()).isEqualTo(ADMIN_ID);
    assertThat(response.reviewNote()).isEqualTo("Lý do không đáp ứng quy chuẩn.");
    assertThat(response.revision()).isEqualTo(2L);
  }

  @Test
  @DisplayName("reject: throws CATALOG_REJECTION_REASON_REQUIRED when reason is blank or null")
  void reject_whenBlankReason_shouldThrow400() {
    ObjectId crId = new ObjectId();
    RejectChangeRequest request = new RejectChangeRequest("   ");

    assertThatThrownBy(() -> service.reject(ADMIN_ID, crId.toHexString(), request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_REJECTION_REASON_REQUIRED);
  }

  @Test
  @DisplayName(
      "reject: throws CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU when claimed by other admin")
  void reject_whenClaimedByOtherAdmin_shouldThrowNotAssignedToYou() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(OTHER_ADMIN_ID)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    RejectChangeRequest request = new RejectChangeRequest("Từ chối.");
    assertThatThrownBy(() -> service.reject(ADMIN_ID, crId.toHexString(), request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU);
  }

  @Test
  @DisplayName("release: moves IN_REVIEW back to PENDING and clears the assignee")
  void release_whenAssignedAdmin_shouldReturnToPending() {
    ObjectId crId = new ObjectId();
    EventChangeRequest cr =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .claimedAt(NOW)
            .revision(1L)
            .build();
    fakeChangeRequestRepo.requests.add(cr);

    EventChangeRequest released =
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.PENDING)
            .revision(2L)
            .build();
    mongoTemplate.crToReturnOnFindAndModify = released;

    EventChangeRequestResponse response = service.release(ADMIN_ID, crId.toHexString());

    assertThat(response.status()).isEqualTo(EventChangeRequest.Status.PENDING);
    assertThat(response.assignedAdminId()).isNull();
    assertThat(response.claimedAt()).isNull();
    assertThat(response.revision()).isEqualTo(2L);

    assertThat(mongoTemplate.lastFindAndModifyClass).isEqualTo(EventChangeRequest.class);
    assertThat(mongoTemplate.lastFindAndModifyQuery.getQueryObject())
        .containsEntry("_id", crId)
        .containsEntry("status", EventChangeRequest.Status.IN_REVIEW)
        .containsEntry("assignedAdminId", ADMIN_ID)
        .containsEntry("revision", 1L);

    Document set = (Document) mongoTemplate.lastFindAndModifyUpdate.getUpdateObject().get("$set");
    assertThat(set).containsEntry("status", EventChangeRequest.Status.PENDING);
    assertThat(set.containsKey("assignedAdminId")).isTrue();
    assertThat(set.get("assignedAdminId")).isNull();
    assertThat(set.containsKey("claimedAt")).isTrue();
    assertThat(set.get("claimedAt")).isNull();
    Document inc = (Document) mongoTemplate.lastFindAndModifyUpdate.getUpdateObject().get("$inc");
    assertThat(inc).containsEntry("revision", 1L);
  }

  @Test
  @DisplayName(
      "release: throws CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU when another admin holds it")
  void release_whenOtherAdminHolds_shouldThrowNotAssigned() {
    ObjectId crId = new ObjectId();
    fakeChangeRequestRepo.requests.add(
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(OTHER_ADMIN_ID)
            .revision(1L)
            .build());

    assertThatThrownBy(() -> service.release(ADMIN_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU);
  }

  @Test
  @DisplayName("release: throws CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU when nobody claimed it")
  void release_whenPending_shouldThrowNotAssigned() {
    ObjectId crId = new ObjectId();
    fakeChangeRequestRepo.requests.add(
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.PENDING)
            .revision(0L)
            .build());

    assertThatThrownBy(() -> service.release(ADMIN_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU);
  }

  @Test
  @DisplayName(
      "release: throws CATALOG_CHANGE_REQUEST_NOT_PENDING when the request is already decided")
  void release_whenAlreadyDecided_shouldThrowNotPending() {
    ObjectId crId = new ObjectId();
    fakeChangeRequestRepo.requests.add(
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.APPROVED)
            .assignedAdminId(ADMIN_ID)
            .revision(3L)
            .build());

    assertThatThrownBy(() -> service.release(ADMIN_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_PENDING);
  }

  @Test
  @DisplayName(
      "release: throws CATALOG_EVENT_CONCURRENT_UPDATE when the guarded write matches nothing")
  void release_whenRevisionChanged_shouldThrowConcurrentUpdate() {
    ObjectId crId = new ObjectId();
    fakeChangeRequestRepo.requests.add(
        EventChangeRequest.builder()
            .id(crId)
            .eventId(EVENT_ID)
            .status(EventChangeRequest.Status.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .revision(1L)
            .build());
    mongoTemplate.crToReturnOnFindAndModify = null;

    assertThatThrownBy(() -> service.release(ADMIN_ID, crId.toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
  }

  @Test
  @DisplayName("release: throws CATALOG_CHANGE_REQUEST_NOT_FOUND when the request does not exist")
  void release_whenMissing_shouldThrowNotFound() {
    assertThatThrownBy(() -> service.release(ADMIN_ID, new ObjectId().toHexString()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND);
  }

  @Test
  @DisplayName("listForAdmin: supports filtering and pagination")
  void listForAdmin_shouldFilterAndPaginate() {
    ObjectId crId1 = new ObjectId();
    EventChangeRequest cr1 =
        EventChangeRequest.builder()
            .id(crId1)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventChangeRequest.Status.PENDING)
            .submittedAt(NOW)
            .revision(0L)
            .build();
    mongoTemplate.changeRequestsToReturnOnFind.add(cr1);
    mongoTemplate.totalCountToReturn = 1;

    AdminChangeRequestListQuery query = new AdminChangeRequestListQuery();
    query.setStatus(EventChangeRequest.Status.PENDING);
    query.setPage(0);
    query.setSize(10);

    PageResponse<EventChangeRequestResponse> page = service.listForAdmin(ADMIN_ID, query);

    assertThat(page.getContent()).hasSize(1);
    assertThat(page.getTotalElements()).isEqualTo(1);
    assertThat(page.getContent().getFirst().id()).isEqualTo(crId1.toHexString());
  }

  private Event buildSampleApprovedEvent() {
    return Event.builder()
        .id(EVENT_ID)
        .orgId(ORG_ID)
        .slug("concert-mua-he-2026")
        .name(
            Category.LocalizedString.builder()
                .vi("Concert Mùa Hè 2026")
                .en("Summer Concert 2026")
                .build())
        .categoryId(new ObjectId())
        .status(EventStatus.APPROVED)
        .saleStartAt(NOW.plus(1, ChronoUnit.DAYS))
        .saleEndAt(NOW.plus(30, ChronoUnit.DAYS))
        .venue(
            Event.Venue.builder()
                .name(
                    Category.LocalizedString.builder()
                        .vi("Nhà thi đấu Phú Thọ")
                        .en("Phu Tho Arena")
                        .build())
                .city(
                    Event.City.builder()
                        .code("HCM")
                        .name(Category.LocalizedString.builder().vi("TP.HCM").en("HCMC").build())
                        .build())
                .address(Category.LocalizedString.builder().vi("1 Lữ Gia").en("1 Lu Gia").build())
                .location(
                    Event.GeoPoint.builder()
                        .type("Point")
                        .coordinates(List.of(106.65, 10.77))
                        .build())
                .maxCapacity(5000)
                .build())
        .feeRateBp(500)
        .feeSource(FeeSource.PLATFORM_DEFAULT)
        .firstApprovedAt(NOW.minus(1, ChronoUnit.DAYS))
        .feeLockedAt(NOW.minus(1, ChronoUnit.DAYS))
        .revision(1L)
        .build();
  }

  static class FakeMongoTemplate extends MongoTemplate {
    Event eventToReturnOnFindOne;
    Event eventToReturnOnFindAndModify;
    EventChangeRequest crToReturnOnFindAndModify;
    Class<?> lastFindAndModifyClass;
    Query lastFindAndModifyQuery;
    UpdateDefinition lastFindAndModifyUpdate;
    List<EventChangeRequest> changeRequestsToReturnOnFind = new ArrayList<>();
    long totalCountToReturn = 0;

    FakeMongoTemplate() {
      super(createDummyFactory());
    }

    private static MongoDatabaseFactory createDummyFactory() {
      return (MongoDatabaseFactory)
          Proxy.newProxyInstance(
              MongoDatabaseFactory.class.getClassLoader(),
              new Class<?>[] {MongoDatabaseFactory.class},
              (proxy, method, args) -> {
                if ("getExceptionTranslator".equals(method.getName())) {
                  return (PersistenceExceptionTranslator) ex -> null;
                }
                return null;
              });
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T findOne(Query query, Class<T> entityClass) {
      if (Event.class.equals(entityClass)) {
        return (T) eventToReturnOnFindOne;
      }
      return null;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T findAndModify(
        Query query, UpdateDefinition update, FindAndModifyOptions options, Class<T> entityClass) {
      lastFindAndModifyClass = entityClass;
      lastFindAndModifyQuery = query;
      lastFindAndModifyUpdate = update;
      if (Event.class.equals(entityClass)) {
        return (T) eventToReturnOnFindAndModify;
      }
      if (EventChangeRequest.class.equals(entityClass)) {
        return (T) crToReturnOnFindAndModify;
      }
      return null;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> List<T> find(Query query, Class<T> entityClass) {
      if (EventChangeRequest.class.equals(entityClass)) {
        return (List<T>) changeRequestsToReturnOnFind;
      }
      return List.of();
    }

    @Override
    public long count(Query query, Class<?> entityClass) {
      return totalCountToReturn;
    }

    @Override
    public com.mongodb.client.result.UpdateResult updateFirst(
        Query query, UpdateDefinition update, Class<?> entityClass) {
      return com.mongodb.client.result.UpdateResult.acknowledged(1L, 1L, null);
    }
  }

  static class FakeEventChangeRequestRepository {
    List<EventChangeRequest> requests = new ArrayList<>();

    EventChangeRequestRepository createProxy() {
      return (EventChangeRequestRepository)
          Proxy.newProxyInstance(
              EventChangeRequestRepository.class.getClassLoader(),
              new Class<?>[] {EventChangeRequestRepository.class},
              (proxy, method, args) -> {
                String methodName = method.getName();
                if ("save".equals(methodName)) {
                  EventChangeRequest cr = (EventChangeRequest) args[0];
                  if (cr.getId() == null) {
                    cr.setId(new ObjectId());
                  }
                  requests.removeIf(r -> r.getId().equals(cr.getId()));
                  requests.add(cr);
                  return cr;
                }
                if ("findById".equals(methodName)) {
                  ObjectId id = (ObjectId) args[0];
                  return requests.stream().filter(r -> r.getId().equals(id)).findFirst();
                }
                if ("findByIdAndEventId".equals(methodName)) {
                  ObjectId id = (ObjectId) args[0];
                  UUID eventId = (UUID) args[1];
                  return requests.stream()
                      .filter(r -> r.getId().equals(id) && r.getEventId().equals(eventId))
                      .findFirst();
                }
                if ("findByEventIdOrderBySubmittedAtDesc".equals(methodName)) {
                  UUID eventId = (UUID) args[0];
                  return requests.stream()
                      .filter(r -> r.getEventId().equals(eventId))
                      .sorted((a, b) -> b.getSubmittedAt().compareTo(a.getSubmittedAt()))
                      .toList();
                }
                if ("existsByEventIdAndStatusIn".equals(methodName)) {
                  UUID eventId = (UUID) args[0];
                  Collection<?> statuses = (Collection<?>) args[1];
                  return requests.stream()
                      .anyMatch(
                          r -> r.getEventId().equals(eventId) && statuses.contains(r.getStatus()));
                }
                return null;
              });
    }
  }

  static class FakeCategoryRepository {
    Map<ObjectId, Category> categories = new HashMap<>();

    CategoryRepository createProxy() {
      return (CategoryRepository)
          Proxy.newProxyInstance(
              CategoryRepository.class.getClassLoader(),
              new Class<?>[] {CategoryRepository.class},
              (proxy, method, args) -> {
                if ("findByIdAndIsActiveTrue".equals(method.getName())) {
                  ObjectId id = (ObjectId) args[0];
                  Category cat = categories.get(id);
                  if (cat != null && cat.isActive()) {
                    return Optional.of(cat);
                  }
                  return Optional.empty();
                }
                return null;
              });
    }
  }

  static class FakeEventSessionRepository {
    List<EventSession> sessions = new ArrayList<>();

    EventSessionRepository createProxy() {
      return (EventSessionRepository)
          Proxy.newProxyInstance(
              EventSessionRepository.class.getClassLoader(),
              new Class<?>[] {EventSessionRepository.class},
              (proxy, method, args) -> {
                if ("findByIdAndEventIdAndDeletedAtIsNull".equals(method.getName())) {
                  String id = (String) args[0];
                  UUID eventId = (UUID) args[1];
                  return sessions.stream()
                      .filter(
                          s ->
                              s.getId().equals(id)
                                  && s.getEventId().equals(eventId)
                                  && s.getDeletedAt() == null)
                      .findFirst();
                }
                if ("findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc"
                    .equals(method.getName())) {
                  UUID eventId = (UUID) args[0];
                  return sessions.stream()
                      .filter(s -> s.getEventId().equals(eventId) && s.getDeletedAt() == null)
                      .toList();
                }
                return null;
              });
    }
  }

  static class FakeMongoOutboxWriter extends MongoOutboxWriter {
    List<EnqueuedMessage> messages = new ArrayList<>();

    record EnqueuedMessage(UUID aggregateEventId, String eventType, Object payload) {}

    FakeMongoOutboxWriter() {
      super(null, null);
    }

    @Override
    public void enqueue(UUID aggregateEventId, String eventType, Object payload) {
      messages.add(new EnqueuedMessage(aggregateEventId, eventType, payload));
    }
  }

  static class FakePublicEventCache extends PublicEventCache {
    List<String> evictedSlugs = new ArrayList<>();

    FakePublicEventCache() {
      super(
          null,
          new ReadCacheProperties(),
          new SimpleMeterRegistry(),
          io.micrometer.observation.ObservationRegistry.NOOP);
    }

    @Override
    public void evictDetail(String slug) {
      evictedSlugs.add(slug);
    }
  }
}
