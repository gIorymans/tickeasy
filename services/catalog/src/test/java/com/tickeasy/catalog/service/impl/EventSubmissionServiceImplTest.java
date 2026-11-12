package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionSummaryResponse;
import com.tickeasy.catalog.model.dto.event.AdminSubmissionListQuery;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.Event.TicketClass;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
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

class EventSubmissionServiceImplTest {

  private static final UUID ORG_ID = UUID.randomUUID();
  private static final UUID ACTOR_ID = UUID.randomUUID();
  private static final UUID EVENT_ID = UUID.randomUUID();
  private static final UUID ADMIN_ID = UUID.randomUUID();

  private FakeEventAccessLoader eventAccessLoader;
  private FakeEventSessionRepository fakeSessionRepo;
  private FakeMongoTemplate mongoTemplate;
  private LocalizedTextMapper localizedTextMapper;
  private EventSubmissionServiceImpl service;

  static class FakeEventAccessLoader extends EventAccessLoader {
    Event eventToReturn;
    boolean throwNotFound;

    FakeEventAccessLoader() {
      super(null, null);
    }

    @Override
    public Event loadForManager(UUID organizationId, UUID actorId, UUID eventId) {
      if (throwNotFound) {
        throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
      }
      return eventToReturn;
    }

    @Override
    public Event load(UUID organizationId, UUID actorId, UUID eventId, boolean write) {
      if (throwNotFound) {
        throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
      }
      return eventToReturn;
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
                if ("findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc"
                    .equals(method.getName())) {
                  return sessions;
                }
                return null;
              });
    }
  }

  static class FakeMongoTemplate extends MongoTemplate {
    Event eventToReturnOnFindAndModify;
    Query lastQuery;
    UpdateDefinition lastUpdate;
    List<Event> findResults = new ArrayList<>();
    long countResult = 0L;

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
    public <T> T findAndModify(
        Query query, UpdateDefinition update, FindAndModifyOptions options, Class<T> entityClass) {
      this.lastQuery = query;
      this.lastUpdate = update;
      return (T) eventToReturnOnFindAndModify;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> List<T> find(Query query, Class<T> entityClass) {
      this.lastQuery = query;
      return (List<T>) findResults;
    }

    @Override
    public long count(Query query, Class<?> entityClass) {
      this.lastQuery = query;
      return countResult;
    }
  }

  @BeforeEach
  void setUp() {
    eventAccessLoader = new FakeEventAccessLoader();
    fakeSessionRepo = new FakeEventSessionRepository();
    mongoTemplate = new FakeMongoTemplate();
    localizedTextMapper = new LocalizedTextMapper();

    service =
        new EventSubmissionServiceImpl(
            eventAccessLoader, fakeSessionRepo.createProxy(), mongoTemplate, localizedTextMapper);
  }

  @Test
  @DisplayName("submit rejects when event status is neither DRAFT nor REJECTED")
  void submitRejectsWhenStatusIsNotDraftOrRejected() {
    eventAccessLoader.eventToReturn = createValidEvent(EventStatus.APPROVED);

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMIT_INVALID_STATUS));

    eventAccessLoader.eventToReturn = createValidEvent(EventStatus.PENDING_APPROVAL);

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMIT_INVALID_STATUS));
  }

  @Test
  @DisplayName(
      "submit rejects when missing banner, invalid sale window, no sessions, or no ticket classes")
  void submitRejectsWhenMissingBannerOrSaleWindowOrSessionsOrTicketClasses() {
    // 1. Missing banner
    Event missingBanner = createValidEvent(EventStatus.DRAFT);
    missingBanner.setBannerUrl("   ");
    eventAccessLoader.eventToReturn = missingBanner;

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_BANNER_REQUIRED));

    // 2. Invalid sale window (end <= start)
    Event invalidSaleWindow = createValidEvent(EventStatus.DRAFT);
    invalidSaleWindow.setSaleEndAt(invalidSaleWindow.getSaleStartAt().minusSeconds(10));
    eventAccessLoader.eventToReturn = invalidSaleWindow;

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SALE_WINDOW_REQUIRED));

    // 3. No sessions
    Event noSessionsEvent = createValidEvent(EventStatus.DRAFT);
    eventAccessLoader.eventToReturn = noSessionsEvent;
    fakeSessionRepo.sessions = List.of();

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SESSIONS_REQUIRED));

    // 4. No ticket classes
    Event noTicketsEvent = createValidEvent(EventStatus.DRAFT);
    noTicketsEvent.setTicketClasses(List.of());
    eventAccessLoader.eventToReturn = noTicketsEvent;
    fakeSessionRepo.sessions = List.of(createValidSession());

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_TICKET_TYPES_REQUIRED));
  }

  @Test
  @DisplayName("submit succeeds from DRAFT and REJECTED states and increments revision")
  void submitSucceedsFromDraftAndRejectedAndIncrementsRevision() {
    for (EventStatus initialStatus : List.of(EventStatus.DRAFT, EventStatus.REJECTED)) {
      Event event = createValidEvent(initialStatus);
      event.setRevision(5L);
      eventAccessLoader.eventToReturn = event;
      fakeSessionRepo.sessions = List.of(createValidSession());

      Event updated = createValidEvent(EventStatus.PENDING_APPROVAL);
      updated.setRevision(6L);
      updated.setApproval(
          ApprovalInfo.builder()
              .status(ApprovalStatus.PENDING)
              .submittedBy(ACTOR_ID)
              .submittedAt(Instant.now())
              .build());

      mongoTemplate.eventToReturnOnFindAndModify = updated;

      EventSubmissionResponse response = service.submit(ORG_ID, ACTOR_ID, EVENT_ID);

      assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
      assertThat(response.eventStatus()).isEqualTo(EventStatus.PENDING_APPROVAL);
      assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
      assertThat(response.submittedBy()).isEqualTo(ACTOR_ID);
      assertThat(response.revision()).isEqualTo(6L);

      Query capturedQuery = mongoTemplate.lastQuery;
      assertThat(capturedQuery.getQueryObject().get("_id")).isEqualTo(EVENT_ID);
      assertThat(capturedQuery.getQueryObject().get("orgId")).isEqualTo(ORG_ID);
      assertThat(capturedQuery.getQueryObject().get("revision")).isEqualTo(5L);
      assertThat(capturedQuery.getQueryObject().get("deletedAt")).isNull();

      UpdateDefinition capturedUpdate = mongoTemplate.lastUpdate;
      assertThat(capturedUpdate.getUpdateObject().get("$inc")).isNotNull();
      assertThat(capturedUpdate.getUpdateObject().get("$set")).isNotNull();
    }
  }

  @Test
  @DisplayName("submit throws concurrent update when findAndModify returns null")
  void submitThrowsConcurrentUpdateWhenFindAndModifyReturnsNull() {
    Event event = createValidEvent(EventStatus.DRAFT);
    eventAccessLoader.eventToReturn = event;
    fakeSessionRepo.sessions = List.of(createValidSession());
    mongoTemplate.eventToReturnOnFindAndModify = null;

    assertThatThrownBy(() -> service.submit(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE));
  }

  @Test
  @DisplayName("cancelSubmission succeeds when PENDING and rejects when IN_REVIEW")
  void cancelSubmissionSucceedsWhenPendingAndRejectsWhenInReview() {
    // 1. Rejects when IN_REVIEW
    Event inReviewEvent = createValidEvent(EventStatus.PENDING_APPROVAL);
    inReviewEvent.setApproval(
        ApprovalInfo.builder()
            .status(ApprovalStatus.IN_REVIEW)
            .assignedAdminId(ADMIN_ID)
            .submittedBy(ACTOR_ID)
            .build());
    eventAccessLoader.eventToReturn = inReviewEvent;

    assertThatThrownBy(() -> service.cancelSubmission(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING));

    // 2. Succeeds when PENDING
    Event pendingEvent = createValidEvent(EventStatus.PENDING_APPROVAL);
    pendingEvent.setRevision(3L);
    pendingEvent.setApproval(
        ApprovalInfo.builder()
            .status(ApprovalStatus.PENDING)
            .submittedBy(ACTOR_ID)
            .submittedAt(Instant.now())
            .build());
    eventAccessLoader.eventToReturn = pendingEvent;

    Event reverted = createValidEvent(EventStatus.DRAFT);
    reverted.setRevision(4L);
    reverted.setApproval(null);
    mongoTemplate.eventToReturnOnFindAndModify = reverted;

    EventSubmissionResponse response = service.cancelSubmission(ORG_ID, ACTOR_ID, EVENT_ID);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.eventStatus()).isEqualTo(EventStatus.DRAFT);
    assertThat(response.approvalStatus()).isNull();
    assertThat(response.revision()).isEqualTo(4L);

    Query capturedQuery = mongoTemplate.lastQuery;
    assertThat(capturedQuery.getQueryObject().get("_id")).isEqualTo(EVENT_ID);
    assertThat(capturedQuery.getQueryObject().get("status"))
        .isEqualTo(EventStatus.PENDING_APPROVAL);
    assertThat(capturedQuery.getQueryObject().get("approval.status"))
        .isEqualTo(ApprovalStatus.PENDING);

    UpdateDefinition capturedUpdate = mongoTemplate.lastUpdate;
    assertThat(capturedUpdate.getUpdateObject().get("$unset")).isNotNull();
  }

  @Test
  @DisplayName("cancelSubmission rejects when event is not PENDING_APPROVAL or approval is null")
  void cancelSubmissionRejectsWhenNotPendingOrApprovalIsNull() {
    Event draftEvent = createValidEvent(EventStatus.DRAFT);
    eventAccessLoader.eventToReturn = draftEvent;

    assertThatThrownBy(() -> service.cancelSubmission(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING));

    Event pendingNoApproval = createValidEvent(EventStatus.PENDING_APPROVAL);
    pendingNoApproval.setApproval(null);
    eventAccessLoader.eventToReturn = pendingNoApproval;

    assertThatThrownBy(() -> service.cancelSubmission(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING));
  }

  @Test
  @DisplayName("cancelSubmission throws when findAndModify returns null")
  void cancelSubmissionThrowsWhenFindAndModifyReturnsNull() {
    Event pendingEvent = createValidEvent(EventStatus.PENDING_APPROVAL);
    pendingEvent.setApproval(
        ApprovalInfo.builder().status(ApprovalStatus.PENDING).submittedBy(ACTOR_ID).build());
    eventAccessLoader.eventToReturn = pendingEvent;
    mongoTemplate.eventToReturnOnFindAndModify = null;

    assertThatThrownBy(() -> service.cancelSubmission(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .satisfies(
            ex ->
                assertThat(((EventException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING));
  }

  @Test
  @DisplayName("getCurrentSubmission loads event and returns mapped submission response")
  void getCurrentSubmissionReturnsStateSuccessfully() {
    Event event = createValidEvent(EventStatus.PENDING_APPROVAL);
    Instant submittedAt = Instant.now().minusSeconds(300);
    event.setApproval(
        ApprovalInfo.builder()
            .status(ApprovalStatus.PENDING)
            .submittedBy(ACTOR_ID)
            .submittedAt(submittedAt)
            .build());
    event.setRevision(2L);
    eventAccessLoader.eventToReturn = event;

    EventSubmissionResponse response = service.getCurrentSubmission(ORG_ID, ACTOR_ID, EVENT_ID);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.eventStatus()).isEqualTo(EventStatus.PENDING_APPROVAL);
    assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    assertThat(response.submittedBy()).isEqualTo(ACTOR_ID);
    assertThat(response.submittedAt()).isEqualTo(submittedAt);
    assertThat(response.revision()).isEqualTo(2L);
  }

  @Test
  @DisplayName("getCurrentSubmission returns null approval fields when event has no approval")
  void getCurrentSubmissionHandlesNullApprovalGracefully() {
    Event event = createValidEvent(EventStatus.DRAFT);
    event.setApproval(null);
    eventAccessLoader.eventToReturn = event;

    EventSubmissionResponse response = service.getCurrentSubmission(ORG_ID, ACTOR_ID, EVENT_ID);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.eventStatus()).isEqualTo(EventStatus.DRAFT);
    assertThat(response.approvalStatus()).isNull();
    assertThat(response.submittedBy()).isNull();
  }

  @Test
  @DisplayName("adminListSubmissions filters by status and assignedToMe with pagination")
  void adminListSubmissionsFiltersByStatusAndAssignedToMe() {
    AdminSubmissionListQuery query = new AdminSubmissionListQuery();
    query.setStatus(ApprovalStatus.PENDING);
    query.setAssignedToMe(true);
    query.setPage(0);
    query.setSize(10);

    Event event = createValidEvent(EventStatus.PENDING_APPROVAL);
    Instant submittedAt = Instant.now().minusSeconds(600);
    Instant claimedAt = Instant.now().minusSeconds(100);
    event.setApproval(
        ApprovalInfo.builder()
            .status(ApprovalStatus.PENDING)
            .submittedBy(ACTOR_ID)
            .submittedAt(submittedAt)
            .assignedAdminId(ADMIN_ID)
            .claimedAt(claimedAt)
            .build());
    event.setSlug("test-concert");

    mongoTemplate.findResults = List.of(event);
    mongoTemplate.countResult = 1L;

    PageResponse<AdminEventSubmissionSummaryResponse> page =
        service.listAdminSubmissions(ADMIN_ID, query);

    assertThat(page.getTotalElements()).isEqualTo(1L);
    assertThat(page.getContent()).hasSize(1);
    AdminEventSubmissionSummaryResponse summary = page.getContent().get(0);
    assertThat(summary.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(summary.orgId()).isEqualTo(ORG_ID);
    assertThat(summary.slug()).isEqualTo("test-concert");
    assertThat(summary.name()).isEqualTo(new LocalizedText("Sự kiện", "Event"));
    assertThat(summary.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    assertThat(summary.assignedAdminId()).isEqualTo(ADMIN_ID);

    Query capturedQuery = mongoTemplate.lastQuery;
    assertThat(capturedQuery.getQueryObject().get("approval.status"))
        .isEqualTo(ApprovalStatus.PENDING);
    assertThat(capturedQuery.getQueryObject().get("status"))
        .isEqualTo(EventStatus.PENDING_APPROVAL);
    assertThat(capturedQuery.getQueryObject().get("approval.assignedAdminId")).isEqualTo(ADMIN_ID);
    assertThat(capturedQuery.getQueryObject().get("deletedAt")).isNull();
  }

  private Event createValidEvent(EventStatus status) {
    Instant now = Instant.now();
    return Event.builder()
        .id(EVENT_ID)
        .orgId(ORG_ID)
        .status(status)
        .name(Category.LocalizedString.builder().vi("Sự kiện").en("Event").build())
        .slug("event-slug")
        .bannerUrl("https://static.tickeasy.com/banner.jpg")
        .saleStartAt(now.minusSeconds(3600))
        .saleEndAt(now.plusSeconds(86400))
        .ticketClasses(
            List.of(
                TicketClass.builder()
                    .id(new ObjectId())
                    .name(Category.LocalizedString.builder().vi("VIP").en("VIP").build())
                    .price(500000L)
                    .totalQuantity(100)
                    .build()))
        .revision(1L)
        .build();
  }

  private EventSession createValidSession() {
    Instant now = Instant.now();
    return EventSession.builder()
        .id(new ObjectId())
        .eventId(EVENT_ID)
        .sessionNo(1)
        .startsAt(now.plusSeconds(172800))
        .endsAt(now.plusSeconds(180000))
        .build();
  }
}
