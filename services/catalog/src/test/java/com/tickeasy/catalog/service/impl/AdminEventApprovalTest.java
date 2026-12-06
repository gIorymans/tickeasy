package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.event.payload.EventApprovedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse;
import com.tickeasy.catalog.model.dto.event.ApproveSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.RejectSubmissionRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.Event.CustomZone;
import com.tickeasy.catalog.model.entity.Event.RefundPolicy;
import com.tickeasy.catalog.model.entity.Event.SalesPolicy;
import com.tickeasy.catalog.model.entity.Event.TicketClass;
import com.tickeasy.catalog.model.entity.Event.Venue;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.EventSessionMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.RefundPolicyMapper;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.ErrorCode;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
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

public abstract class AdminEventApprovalTest {

  protected static final UUID EVENT_ID = UUID.randomUUID();
  protected static final UUID ORG_ID = UUID.randomUUID();
  protected static final UUID ADMIN_ID = UUID.randomUUID();
  protected static final UUID OTHER_ADMIN_ID = UUID.randomUUID();
  protected static final Instant NOW = Instant.parse("2026-06-01T10:00:00Z");

  protected FakeMongoTemplate mongoTemplate;
  protected FakeEventSessionRepository fakeSessionRepo;
  protected FakeSeatMapRepository fakeSeatMapRepo;
  protected FakeSeatRepository fakeSeatRepo;
  protected FakePlatformConfigRepository fakeConfigRepo;
  protected FakeFeeResolutionService fakeFeeService;
  protected FakeMongoOutboxWriter fakeOutboxWriter;
  protected FakePublicEventCache fakePublicCache;
  protected AdminEventSubmissionServiceImpl service;

  @BeforeEach
  void setUp() {
    mongoTemplate = new FakeMongoTemplate();
    fakeSessionRepo = new FakeEventSessionRepository();
    fakeSeatMapRepo = new FakeSeatMapRepository();
    fakeSeatRepo = new FakeSeatRepository();
    fakeConfigRepo = new FakePlatformConfigRepository();
    fakeFeeService = new FakeFeeResolutionService();
    fakeOutboxWriter = new FakeMongoOutboxWriter();
    fakePublicCache = new FakePublicEventCache();
    AfterCommitExecutor afterCommitExecutor = new AfterCommitExecutor();

    LocalizedTextMapper localizedTextMapper = new LocalizedTextMapper();
    SalesPolicyMapper salesPolicyMapper = new SalesPolicyMapper();
    RefundPolicyMapper refundPolicyMapper = new RefundPolicyMapper();
    TicketTypeMapper ticketTypeMapper = new TicketTypeMapper(localizedTextMapper);
    EventSessionMapper eventSessionMapper = new EventSessionMapper();

    service =
        new AdminEventSubmissionServiceImpl(
            mongoTemplate,
            fakeSessionRepo.createProxy(),
            fakeSeatMapRepo.createProxy(),
            fakeSeatRepo.createProxy(),
            fakeConfigRepo.createProxy(),
            fakeFeeService,
            fakeOutboxWriter,
            afterCommitExecutor,
            fakePublicCache,
            event -> {},
            localizedTextMapper,
            salesPolicyMapper,
            refundPolicyMapper,
            ticketTypeMapper,
            eventSessionMapper);
  }

  protected Event buildSampleEvent(EventStatus status, ApprovalStatus approvalStatus) {
    ApprovalInfo approval = null;
    if (approvalStatus != null) {
      approval =
          ApprovalInfo.builder()
              .status(approvalStatus)
              .submittedBy(UUID.randomUUID())
              .submittedAt(NOW.minusSeconds(3600))
              .assignedAdminId(approvalStatus == ApprovalStatus.IN_REVIEW ? ADMIN_ID : null)
              .claimedAt(approvalStatus == ApprovalStatus.IN_REVIEW ? NOW.minusSeconds(1800) : null)
              .build();
    }

    return Event.builder()
        .id(EVENT_ID)
        .orgId(ORG_ID)
        .slug("summer-concert-2026")
        .name(new Category.LocalizedString("Concert Mùa Hè 2026", "Summer Concert 2026"))
        .venue(
            Venue.builder()
                .name(new Category.LocalizedString("Phú Thọ", "Phu Tho"))
                .city(
                    Event.City.builder()
                        .code("HCM")
                        .name(new Category.LocalizedString("TP. Hồ Chí Minh", "Ho Chi Minh City"))
                        .build())
                .maxCapacity(5000)
                .build())
        .description(new Category.LocalizedString("Mô tả", "Description"))
        .bannerUrl("https://example.com/banner.png")
        .saleStartAt(NOW.minusSeconds(7200))
        .saleEndAt(NOW.plusSeconds(86400 * 30))
        .status(status)
        .approval(approval)
        .revision(1L)
        .ticketClasses(
            List.of(
                TicketClass.builder()
                    .id(UUID.randomUUID().toString())
                    .name(new Category.LocalizedString("Vé VIP", "VIP Ticket"))
                    .price(500000L)
                    .totalQuantity(100)
                    .seatType(SeatType.NUMBERED)
                    .build()))
        .customZones(
            List.of(
                CustomZone.builder()
                    .id("zone-a")
                    .name("Khu A")
                    .color("#FF0000")
                    .capacity(500)
                    .build()))
        .salesPolicy(
            SalesPolicy.builder()
                .maxTicketsPerAccount(4)
                .waitingRoomEnabled(true)
                .recipientIdentityRequired(false)
                .build())
        .refundPolicy(
            RefundPolicy.builder()
                .type(RefundPolicyType.TIERED)
                .version("1")
                .configVersion("v1")
                .tiers(
                    List.of(
                        Event.RefundTier.builder()
                            .minHoursBeforeSession(24)
                            .refundRateBp(8000)
                            .build()))
                .build())
        .build();
  }

  protected void addSession() {
    fakeSessionRepo.sessions.add(
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(EVENT_ID)
            .sessionNo(1)
            .startsAt(NOW.plusSeconds(86400 * 10))
            .endsAt(NOW.plusSeconds(86400 * 10 + 7200))
            .status(EventSessionStatus.SCHEDULED)
            .build());
  }

  protected static Event.RefundTier refundTier(int minHoursBeforeSession, int refundRateBp) {
    return Event.RefundTier.builder()
        .minHoursBeforeSession(minHoursBeforeSession)
        .refundRateBp(refundRateBp)
        .build();
  }

  protected static PlatformConfig financeConfig(int ceiling, String configVersion) {
    return PlatformConfig.builder()
        .key("FINANCE_DEFAULTS")
        .defaultFeeRateBp(500)
        .gatewayPaymentFeeRateBp(200)
        .buyerCancellationMaxRefundRateBp(ceiling)
        .refundPolicyConfigVersion(configVersion)
        .build();
  }

  protected Document updatedSet() {
    return (Document) mongoTemplate.lastUpdate.getUpdateObject().get("$set");
  }

  @Test
  @DisplayName("getDetail: returns comprehensive submission details when event exists")
  void getDetail_whenEventExists_shouldReturnComprehensiveDetail() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.PENDING);
    mongoTemplate.eventToReturnOnFindOne = event;

    EventSession session =
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(EVENT_ID)
            .sessionNo(1)
            .startsAt(NOW.plusSeconds(86400 * 10))
            .endsAt(NOW.plusSeconds(86400 * 10 + 7200))
            .status(EventSessionStatus.SCHEDULED)
            .build();
    fakeSessionRepo.sessions.add(session);

    fakeConfigRepo.config =
        PlatformConfig.builder()
            .key("FINANCE_DEFAULTS")
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(200)
            .refundPolicyConfigVersion("v1")
            .buyerCancellationMaxRefundRateBp(9000)
            .build();

    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    AdminEventSubmissionDetailResponse response = service.getDetail(EVENT_ID);

    assertThat(response.id()).isEqualTo(EVENT_ID.toString());
    assertThat(response.slug()).isEqualTo("summer-concert-2026");
    assertThat(response.status()).isEqualTo(EventStatus.PENDING_APPROVAL);
    assertThat(response.feeRateBp()).isEqualTo(500);
    assertThat(response.feeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
    assertThat(response.sessions()).hasSize(1);
    assertThat(response.ticketClasses()).hasSize(1);
    assertThat(response.salesPolicy().maxTicketsPerAccount()).isEqualTo(4);
    assertThat(response.refundPolicy().type()).isEqualTo(RefundPolicyType.TIERED);
  }

  @Test
  @DisplayName("getDetail: throws CATALOG_EVENT_NOT_FOUND when event does not exist")
  void getDetail_whenEventNotFound_shouldThrow404() {
    mongoTemplate.eventToReturnOnFindOne = null;

    assertThatThrownBy(() -> service.getDetail(EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_NOT_FOUND);
  }

  @Test
  @DisplayName("claim: successfully transitions PENDING -> IN_REVIEW and assigns admin")
  void claim_whenPending_shouldTransitionToInReview() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.PENDING);
    Event updated = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    updated.setRevision(2L);

    mongoTemplate.eventToReturnOnFindAndModify = updated;

    EventSubmissionResponse response = service.claim(ADMIN_ID, EVENT_ID);

    assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.IN_REVIEW);
    assertThat(response.assignedAdminId()).isEqualTo(ADMIN_ID);
    assertThat(response.revision()).isEqualTo(2L);
  }

  @Test
  @DisplayName("claim: throws CATALOG_SUBMISSION_ALREADY_CLAIMED when already IN_REVIEW")
  void claim_whenAlreadyInReview_shouldThrow409AlreadyClaimed() {
    mongoTemplate.eventToReturnOnFindAndModify = null;
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    mongoTemplate.eventToReturnOnFindOne = event;

    assertThatThrownBy(() -> service.claim(ADMIN_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SUBMISSION_ALREADY_CLAIMED);
  }

  @Test
  @DisplayName("claim: throws CATALOG_EVENT_NOT_FOUND when event does not exist")
  void claim_whenNotFound_shouldThrow404() {
    mongoTemplate.eventToReturnOnFindAndModify = null;
    mongoTemplate.eventToReturnOnFindOne = null;

    assertThatThrownBy(() -> service.claim(ADMIN_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_NOT_FOUND);
  }

  @Test
  @DisplayName("claim: throws CATALOG_EVENT_SUBMISSION_NOT_PENDING when status is DRAFT")
  void claim_whenDraft_shouldThrow409NotPending() {
    mongoTemplate.eventToReturnOnFindAndModify = null;
    Event event = buildSampleEvent(EventStatus.DRAFT, null);
    mongoTemplate.eventToReturnOnFindOne = event;

    assertThatThrownBy(() -> service.claim(ADMIN_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
  }

  @Test
  @DisplayName("release: successfully transitions IN_REVIEW -> PENDING when claimed by same admin")
  void release_whenClaimedByAdmin_shouldTransitionToPending() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    Event updated = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.PENDING);
    updated.setRevision(2L);

    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;

    EventSubmissionResponse response = service.release(ADMIN_ID, EVENT_ID);

    assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    assertThat(response.assignedAdminId()).isNull();
    assertThat(response.revision()).isEqualTo(2L);
  }

  @Test
  @DisplayName(
      "release: throws CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU when claimed by another admin")
  void release_whenClaimedByOtherAdmin_shouldThrow409() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.getApproval().setAssignedAdminId(OTHER_ADMIN_ID);
    mongoTemplate.eventToReturnOnFindOne = event;

    assertThatThrownBy(() -> service.release(ADMIN_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU);
  }

  @Test
  @DisplayName("approve: locks fee, enqueues EVENT_APPROVED outbox, and evicts cache")
  void approve_whenValid_shouldApproveAndLockFeeAndEnqueueOutbox() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setFeeRateBp(350);
    updated.setFeeSource(FeeSource.ORGANIZATION_OVERRIDE);
    updated.setFirstApprovedAt(NOW);
    updated.setFeeLockedAt(NOW);
    updated.setRevision(2L);

    ObjectId seatMapId = new ObjectId();
    EventSession session =
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(EVENT_ID)
            .sessionNo(1)
            .startsAt(NOW.plusSeconds(86400 * 10))
            .endsAt(NOW.plusSeconds(86400 * 10 + 7200))
            .seatMapId(seatMapId)
            .build();
    fakeSessionRepo.sessions.add(session);

    SeatMap seatMap =
        SeatMap.builder()
            .id(seatMapId)
            .zones(
                List.of(
                    SeatMap.Zone.builder()
                        .id("vip")
                        .name("VIP")
                        .type(SeatMap.Zone.Type.SEATED)
                        .capacity(50)
                        .build()))
            .build();
    fakeSeatMapRepo.seatMap = seatMap;

    Seat seat =
        Seat.builder()
            .id(new ObjectId())
            .seatMapId(seatMapId)
            .zoneId("vip")
            .row("A")
            .col(1)
            .label("A-1")
            .build();
    fakeSeatRepo.seats.add(seat);

    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;

    fakeConfigRepo.config = financeConfig(9_000, "rp-v1");
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(350, FeeSource.ORGANIZATION_OVERRIDE, 200);

    ApproveSubmissionRequest request = new ApproveSubmissionRequest("Hồ sơ hợp lệ");
    EventSubmissionResponse response = service.approve(ADMIN_ID, EVENT_ID, request);

    assertThat(response.eventStatus()).isEqualTo(EventStatus.APPROVED);
    assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.APPROVED);
    assertThat(updatedSet().get("refundPolicy.configVersion")).isEqualTo("rp-v1");

    assertThat(fakeOutboxWriter.messages).hasSize(1);
    var outboxMsg = fakeOutboxWriter.messages.getFirst();
    assertThat(outboxMsg.eventType()).isEqualTo("EVENT_APPROVED");
    assertThat(outboxMsg.aggregateEventId()).isEqualTo(EVENT_ID);
    assertThat(outboxMsg.payload()).isInstanceOf(EventApprovedPayload.class);

    EventApprovedPayload payload = (EventApprovedPayload) outboxMsg.payload();
    assertThat(payload.feeRateBp()).isEqualTo(350);
    assertThat(payload.feeSource()).isEqualTo(FeeSource.ORGANIZATION_OVERRIDE);
    assertThat(payload.sessions()).hasSize(1);
    assertThat(payload.sessions().getFirst().zones()).hasSize(1);
    assertThat(payload.sessions().getFirst().seats()).hasSize(1);
    assertThat(payload.sessions().getFirst().seats().getFirst().label()).isEqualTo("A-1");

    assertThat(fakePublicCache.evictedSlugs).contains("summer-concert-2026");
  }

  @Test
  @DisplayName("approve: throws CATALOG_EVENT_SESSIONS_REQUIRED when event has no sessions")
  void approve_whenNoSessions_shouldThrowSessionsRequired() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    mongoTemplate.eventToReturnOnFindOne = event;
    fakeSessionRepo.sessions.clear();

    assertThatThrownBy(() -> service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_SESSIONS_REQUIRED);
  }

  @Test
  @DisplayName(
      "approve: throws CATALOG_EVENT_TICKET_TYPES_REQUIRED when event has no ticket classes")
  void approve_whenNoTicketClasses_shouldThrowTicketTypesRequired() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.setTicketClasses(List.of());
    mongoTemplate.eventToReturnOnFindOne = event;

    EventSession session =
        EventSession.builder().id(UUID.randomUUID().toString()).eventId(EVENT_ID).build();
    fakeSessionRepo.sessions.add(session);

    assertThatThrownBy(() -> service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_TICKET_TYPES_REQUIRED);
  }

  @Test
  @DisplayName(
      "approve: throws CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU when claimed by another admin")
  void approve_whenClaimedByOtherAdmin_shouldThrowNotAssignedToYou() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.getApproval().setAssignedAdminId(OTHER_ADMIN_ID);
    mongoTemplate.eventToReturnOnFindOne = event;

    assertThatThrownBy(() -> service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU);
  }

  @Test
  @DisplayName("approve: rejects the first approval when a tier exceeds the current ceiling")
  void approve_whenFirstApprovalAndTierAboveCeiling_shouldThrowRateInvalid() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.getRefundPolicy().setTiers(List.of(refundTier(24, 7_000)));
    mongoTemplate.eventToReturnOnFindOne = event;
    addSession();
    fakeConfigRepo.config = financeConfig(5_000, "rp-v2");
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    assertThatThrownBy(() -> service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_REFUND_POLICY_RATE_INVALID);
    assertThat(mongoTemplate.lastUpdate).isNull();
    assertThat(fakeOutboxWriter.messages).isEmpty();
  }

  @Test
  @DisplayName("approve: stamps the current refund config version on the first approval")
  void approve_whenFirstApproval_shouldStampCurrentRefundConfigVersion() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setFirstApprovedAt(NOW);
    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;
    addSession();
    fakeConfigRepo.config = financeConfig(9_000, "rp-v2");
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest());

    assertThat(updatedSet().get("refundPolicy.configVersion")).isEqualTo("rp-v2");
    assertThat(updatedSet()).doesNotContainKey("refundPolicy.version");
  }

  @Test
  @DisplayName("approve: an empty tier list still stamps the current refund config version")
  void approve_whenPolicyHasNoTiers_shouldStampConfigVersion() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.getRefundPolicy().setTiers(List.of());
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setFirstApprovedAt(NOW);
    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;
    addSession();
    fakeConfigRepo.config = financeConfig(5_000, "rp-v2");
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest());

    assertThat(updatedSet().get("refundPolicy.configVersion")).isEqualTo("rp-v2");
  }

  @Test
  @DisplayName("approve: a tier exactly at the ceiling is accepted and stamped")
  void approve_whenTierEqualsCeiling_shouldApproveWithConfigVersion() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.getRefundPolicy().setTiers(List.of(refundTier(24, 5_000)));
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setFirstApprovedAt(NOW);
    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;
    addSession();
    fakeConfigRepo.config = financeConfig(5_000, "rp-v2");
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest());

    assertThat(updatedSet().get("refundPolicy.configVersion")).isEqualTo("rp-v2");
    assertThat(fakeOutboxWriter.messages).hasSize(1);
  }

  @Test
  @DisplayName("approve: an event without a refund policy approves without finance config")
  void approve_whenEventHasNoRefundPolicy_shouldSkipFinanceConfig() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.setRefundPolicy(null);
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setRefundPolicy(null);
    updated.setFirstApprovedAt(NOW);
    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;
    addSession();
    fakeConfigRepo.config = null;
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest());

    assertThat(updatedSet()).doesNotContainKey("refundPolicy.configVersion");
    assertThat(updatedSet()).doesNotContainKey("refundPolicy.version");
    assertThat(fakeOutboxWriter.messages).hasSize(1);
  }

  @Test
  @DisplayName("approve: a re-approval keeps the snapshot and skips the ceiling check")
  void approve_whenReApproval_shouldKeepConfigVersionAndSkipCeiling() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    event.setFirstApprovedAt(NOW.minusSeconds(86_400));
    event.getRefundPolicy().setVersion("refund-policy-v1");
    event.getRefundPolicy().setConfigVersion("rp-v1");
    event.getRefundPolicy().setTiers(List.of(refundTier(24, 7_000)));
    Event updated = buildSampleEvent(EventStatus.APPROVED, ApprovalStatus.APPROVED);
    updated.setFirstApprovedAt(NOW.minusSeconds(86_400));
    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;
    addSession();
    fakeConfigRepo.config = financeConfig(5_000, "rp-v2");

    service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest());

    assertThat(updatedSet()).doesNotContainKey("refundPolicy.configVersion");
    assertThat(updatedSet()).doesNotContainKey("refundPolicy.version");
  }

  @Test
  @DisplayName("approve: the first approval fails when the finance config is missing")
  void approve_whenFinanceConfigMissing_shouldThrowUnavailable() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    mongoTemplate.eventToReturnOnFindOne = event;
    addSession();
    fakeConfigRepo.config = null;
    fakeFeeService.feeToReturn =
        new FeeResolutionService.ResolvedFee(500, FeeSource.PLATFORM_DEFAULT, 200);

    assertThatThrownBy(() -> service.approve(ADMIN_ID, EVENT_ID, new ApproveSubmissionRequest()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
  }

  @Test
  @DisplayName("reject: successfully transitions IN_REVIEW -> REJECTED with mandatory reason")
  void reject_whenValidReason_shouldTransitionToRejected() {
    Event event = buildSampleEvent(EventStatus.PENDING_APPROVAL, ApprovalStatus.IN_REVIEW);
    Event updated = buildSampleEvent(EventStatus.REJECTED, ApprovalStatus.REJECTED);
    updated.getApproval().setReviewNote("Vui lòng bổ sung giấy phép biểu diễn.");
    updated.setRevision(2L);

    mongoTemplate.eventToReturnOnFindOne = event;
    mongoTemplate.eventToReturnOnFindAndModify = updated;

    RejectSubmissionRequest request =
        new RejectSubmissionRequest("Vui lòng bổ sung giấy phép biểu diễn.");
    EventSubmissionResponse response = service.reject(ADMIN_ID, EVENT_ID, request);

    assertThat(response.eventStatus()).isEqualTo(EventStatus.REJECTED);
    assertThat(response.approvalStatus()).isEqualTo(ApprovalStatus.REJECTED);
    assertThat(response.reviewNote()).isEqualTo("Vui lòng bổ sung giấy phép biểu diễn.");
    assertThat(response.revision()).isEqualTo(2L);
  }

  @Test
  @DisplayName("reject: throws CATALOG_REJECTION_REASON_REQUIRED when reason is blank or null")
  void reject_whenBlankReason_shouldThrow400() {
    RejectSubmissionRequest request = new RejectSubmissionRequest("   ");

    assertThatThrownBy(() -> service.reject(ADMIN_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_REJECTION_REASON_REQUIRED);
  }

  static class FakeMongoTemplate extends MongoTemplate {
    Event eventToReturnOnFindOne;
    Event eventToReturnOnFindAndModify;
    Query lastQuery;
    UpdateDefinition lastUpdate;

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
      this.lastQuery = query;
      return (T) eventToReturnOnFindOne;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T findAndModify(
        Query query, UpdateDefinition update, FindAndModifyOptions options, Class<T> entityClass) {
      this.lastQuery = query;
      this.lastUpdate = update;
      return (T) eventToReturnOnFindAndModify;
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

  static class FakeSeatMapRepository {
    SeatMap seatMap;

    SeatMapRepository createProxy() {
      return (SeatMapRepository)
          Proxy.newProxyInstance(
              SeatMapRepository.class.getClassLoader(),
              new Class<?>[] {SeatMapRepository.class},
              (proxy, method, args) -> {
                if ("findById".equals(method.getName())) {
                  return Optional.ofNullable(seatMap);
                }
                return null;
              });
    }
  }

  static class FakeSeatRepository {
    List<Seat> seats = new ArrayList<>();

    SeatRepository createProxy() {
      return (SeatRepository)
          Proxy.newProxyInstance(
              SeatRepository.class.getClassLoader(),
              new Class<?>[] {SeatRepository.class},
              (proxy, method, args) -> {
                if ("findBySeatMapId".equals(method.getName())) {
                  return seats;
                }
                return null;
              });
    }
  }

  static class FakePlatformConfigRepository {
    PlatformConfig config;

    PlatformConfigRepository createProxy() {
      return (PlatformConfigRepository)
          Proxy.newProxyInstance(
              PlatformConfigRepository.class.getClassLoader(),
              new Class<?>[] {PlatformConfigRepository.class},
              (proxy, method, args) -> {
                if ("findByKey".equals(method.getName())) {
                  return Optional.ofNullable(config);
                }
                return null;
              });
    }
  }

  static class FakeFeeResolutionService implements FeeResolutionService {
    ResolvedFee feeToReturn;

    @Override
    public ResolvedFee resolveEffectiveFee(Event event, Instant at) {
      return feeToReturn;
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
