package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideListQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideResponse;
import com.tickeasy.catalog.model.dto.event.SystemParametersResponse;
import com.tickeasy.catalog.model.dto.event.UpdateDefaultFeeRateRequest;
import com.tickeasy.catalog.model.dto.event.UpdateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.UpdateSystemParametersRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.FeeRateOverrideRepository;
import com.tickeasy.catalog.repository.PlatformConfigChangeRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;

class AdminFeeAndParameterServiceImplTest {

  private static final UUID ADMIN_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000099");
  private static final UUID ORG_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000010");
  private static final UUID MANAGER_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000001");
  private static final UUID EVENT_ID = UUID.fromString("0195f8b0-1234-7000-8000-000000000001");
  private static final ObjectId LEGACY_SEED_OBJECT_ID = new ObjectId("000000000000000000000000");

  private FakePlatformConfigRepository fakeConfigRepo;
  private FakePlatformConfigChangeRepository fakeChangeRepo;
  private FakeFeeRateOverrideRepository fakeOverrideRepo;
  private FakeEventRepository fakeEventRepo;
  private AdminFeeAndParameterServiceImpl service;
  private FeePreviewServiceImpl feePreviewService;
  private Event currentEvent;

  @BeforeEach
  void setUp() {
    fakeConfigRepo = new FakePlatformConfigRepository();
    fakeChangeRepo = new FakePlatformConfigChangeRepository();
    fakeOverrideRepo = new FakeFeeRateOverrideRepository();
    fakeEventRepo = new FakeEventRepository();

    PlatformConfigRepository configProxy = fakeConfigRepo.createProxy();
    FeeRateOverrideRepository overrideProxy = fakeOverrideRepo.createProxy();
    EventRepository eventProxy = fakeEventRepo.createProxy();

    AdminSystemParameterService systemParameterService =
        new AdminSystemParameterServiceImpl(configProxy, fakeChangeRepo.createProxy());
    service =
        new AdminFeeAndParameterServiceImpl(
            configProxy,
            overrideProxy,
            eventProxy,
            systemParameterService,
            fakeChangeRepo.createProxy());

    FeeResolutionService feeResolutionService =
        new FeeResolutionServiceImpl(configProxy, overrideProxy);

    EventAccessLoader fakeAccessLoader =
        new EventAccessLoader(null, null) {
          @Override
          public Event loadForManager(UUID organizationId, UUID actorId, UUID eventId) {
            Event found = fakeEventRepo.events.get(eventId);
            if (found == null
                || found.getDeletedAt() != null
                || !organizationId.equals(found.getOrgId())) {
              throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
            }
            return found;
          }
        };

    feePreviewService =
        new FeePreviewServiceImpl(fakeAccessLoader, configProxy, feeResolutionService);

    fakeConfigRepo.configs.put(
        "FINANCE_DEFAULTS",
        PlatformConfig.builder()
            .id(new ObjectId())
            .key("FINANCE_DEFAULTS")
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(200)
            .buyerCancellationMaxRefundRateBp(10000)
            .currency("VND")
            .financeConfigVersion("v1")
            .updatedBy(LEGACY_SEED_OBJECT_ID)
            .updatedAt(Instant.parse("2026-01-01T00:00:00Z"))
            .build());

    currentEvent =
        Event.builder()
            .id(EVENT_ID)
            .orgId(ORG_ID)
            .status(EventStatus.DRAFT)
            .ticketClasses(
                List.of(
                    Event.TicketClass.builder()
                        .id(UUID.randomUUID().toString())
                        .name(new Category.LocalizedString("VIP Ticket VI", "VIP Ticket EN"))
                        .price(500_000L)
                        .build()))
            .build();
    fakeEventRepo.events.put(EVENT_ID, currentEvent);
  }

  @Test
  @DisplayName("updateDefaultFeeRateUpdatesFinanceDefaultsAndPreservesBackwardCompatibleUpdatedBy")
  void updateDefaultFeeRateUpdatesFinanceDefaultsAndPreservesBackwardCompatibleUpdatedBy() {
    DefaultFeeRateResponse initial = service.getDefaultFeeRate();
    assertThat(initial.defaultFeeRateBp()).isEqualTo(500);
    assertThat(initial.gatewayPaymentFeeRateBp()).isEqualTo(200);
    assertThat(initial.updatedBy()).isEqualTo(LEGACY_SEED_OBJECT_ID.toHexString());

    UpdateDefaultFeeRateRequest updateRequest =
        UpdateDefaultFeeRateRequest.builder()
            .defaultFeeRateBp(450)
            .gatewayPaymentFeeRateBp(180)
            .build();

    DefaultFeeRateResponse updated = service.updateDefaultFeeRate(ADMIN_ID, updateRequest);
    assertThat(updated.defaultFeeRateBp()).isEqualTo(450);
    assertThat(updated.gatewayPaymentFeeRateBp()).isEqualTo(180);
    assertThat(updated.updatedBy()).isEqualTo(ADMIN_ID.toString());
    assertThat(updated.updatedAt()).isNotNull();

    PlatformConfig persisted = fakeConfigRepo.configs.get("FINANCE_DEFAULTS");
    assertThat(persisted.getUpdatedBy()).isEqualTo(LEGACY_SEED_OBJECT_ID);
    assertThat(persisted.getUpdatedByUserId()).isEqualTo(ADMIN_ID);

    assertThatThrownBy(
            () ->
                service.updateDefaultFeeRate(
                    ADMIN_ID,
                    UpdateDefaultFeeRateRequest.builder().defaultFeeRateBp(10001).build()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);

    assertThatThrownBy(
            () ->
                service.updateDefaultFeeRate(
                    ADMIN_ID, UpdateDefaultFeeRateRequest.builder().defaultFeeRateBp(-1).build()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);

    fakeConfigRepo.configs.remove("FINANCE_DEFAULTS");
    assertThatThrownBy(() -> service.getDefaultFeeRate())
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
  }

  @Test
  @DisplayName("defaultFeeRateNoLongerExposesSettlementScheduleFields")
  void defaultFeeRateNoLongerExposesSettlementScheduleFields() {
    DefaultFeeRateResponse response = service.getDefaultFeeRate();

    assertThat(
            Arrays.stream(DefaultFeeRateResponse.class.getRecordComponents())
                .map(RecordComponent::getName))
        .containsExactly(
            "defaultFeeRateBp",
            "gatewayPaymentFeeRateBp",
            "buyerCancellationMaxRefundRateBp",
            "currency",
            "financeConfigVersion",
            "updatedBy",
            "updatedAt");
    assertThat(response.defaultFeeRateBp()).isEqualTo(500);
    assertThat(response.gatewayPaymentFeeRateBp()).isEqualTo(200);
    assertThat(response.buyerCancellationMaxRefundRateBp()).isEqualTo(10_000);
    assertThat(response.currency()).isEqualTo("VND");
    assertThat(response.financeConfigVersion()).isEqualTo("v1");
    assertThat(response.updatedBy()).isEqualTo(LEGACY_SEED_OBJECT_ID.toHexString());
    assertThat(response.updatedAt()).isEqualTo(Instant.parse("2026-01-01T00:00:00Z"));
  }

  @Test
  @DisplayName("createOverrideRejectsWhenEffectiveToIsNotAfterEffectiveFrom")
  void createOverrideRejectsWhenEffectiveToIsNotAfterEffectiveFrom() {
    Instant from = Instant.parse("2026-06-01T00:00:00Z");

    CreateFeeRateOverrideRequest equalDatesRequest =
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(300)
            .reason("Partner promotion")
            .effectiveFrom(from)
            .effectiveTo(from)
            .build();

    assertThatThrownBy(() -> service.createOverride(ADMIN_ID, equalDatesRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_INVALID_EFFECTIVE_DATE_RANGE);

    CreateFeeRateOverrideRequest invertedDatesRequest =
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(300)
            .reason("Partner promotion")
            .effectiveFrom(from)
            .effectiveTo(from.minusSeconds(3600))
            .build();

    assertThatThrownBy(() -> service.createOverride(ADMIN_ID, invertedDatesRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_INVALID_EFFECTIVE_DATE_RANGE);
  }

  @Test
  @DisplayName("createOverrideRejectsDuplicateActiveTarget")
  void createOverrideRejectsDuplicateActiveTarget() {
    CreateFeeRateOverrideRequest request =
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(350)
            .reason("Strategic partner Q2")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build();

    FeeRateOverrideResponse created = service.createOverride(ADMIN_ID, request);
    assertThat(created.id()).isNotBlank();
    assertThat(created.scope()).isEqualTo(FeeRateOverride.Scope.ORGANIZATION);
    assertThat(created.targetId()).isEqualTo(ORG_ID);
    assertThat(created.feeRateBp()).isEqualTo(350);

    assertThatThrownBy(() -> service.createOverride(ADMIN_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE);

    FeeRateOverrideListQuery query =
        new FeeRateOverrideListQuery(FeeRateOverride.Scope.ORGANIZATION, ORG_ID);
    PageResponse<FeeRateOverrideResponse> page = service.listOverrides(query);
    assertThat(page.getContent()).hasSize(1);
    assertThat(page.getContent().getFirst().id()).isEqualTo(created.id());

    service.deleteOverride(ADMIN_ID, created.id());
    assertThat(service.listOverrides(query).getContent()).isEmpty();

    FeeRateOverrideResponse recreated = service.createOverride(ADMIN_ID, request);
    assertThat(recreated.id()).isNotEqualTo(created.id());
  }

  @Test
  @DisplayName("createUpdateAndDeleteEventOverrideRejectWhenEventFeeIsAlreadyLocked")
  void createUpdateAndDeleteEventOverrideRejectWhenEventFeeIsAlreadyLocked() {
    CreateFeeRateOverrideRequest createRequest =
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(250)
            .reason("Special festival sponsorship")
            .effectiveFrom(Instant.now().minusSeconds(300))
            .build();

    FeeRateOverrideResponse override = service.createOverride(ADMIN_ID, createRequest);
    assertThat(override.feeRateBp()).isEqualTo(250);

    UpdateFeeRateOverrideRequest updateRequest =
        UpdateFeeRateOverrideRequest.builder()
            .feeRateBp(200)
            .reason("Updated festival sponsorship")
            .effectiveFrom(Instant.now().minusSeconds(300))
            .build();

    FeeRateOverrideResponse updatedOverride =
        service.updateOverride(ADMIN_ID, override.id(), updateRequest);
    assertThat(updatedOverride.feeRateBp()).isEqualTo(200);

    currentEvent.setFirstApprovedAt(Instant.now());
    currentEvent.setFeeLockedAt(Instant.now());
    currentEvent.setFeeRateBp(200);
    currentEvent.setFeeSource(FeeSource.EVENT_OVERRIDE);

    assertThatThrownBy(() -> service.updateOverride(ADMIN_ID, override.id(), updateRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);

    assertThatThrownBy(() -> service.deleteOverride(ADMIN_ID, override.id()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);

    UUID secondLockedEventId = UUID.randomUUID();
    fakeEventRepo.events.put(
        secondLockedEventId,
        Event.builder()
            .id(secondLockedEventId)
            .orgId(ORG_ID)
            .status(EventStatus.APPROVED)
            .firstApprovedAt(Instant.now())
            .feeLockedAt(Instant.now())
            .feeRateBp(500)
            .feeSource(FeeSource.PLATFORM_DEFAULT)
            .build());

    CreateFeeRateOverrideRequest lockedEventCreateRequest =
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(secondLockedEventId)
            .feeRateBp(300)
            .reason("Attempt override after approval")
            .build();

    assertThatThrownBy(() -> service.createOverride(ADMIN_ID, lockedEventCreateRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);
  }

  @Test
  @DisplayName("feePreviewReflectsOrganizationAndEventOverridesBeforeLockAndIgnoresThemAfterLock")
  void feePreviewReflectsOrganizationAndEventOverridesBeforeLockAndIgnoresThemAfterLock() {
    FeePreviewResponse defaultPreview = feePreviewService.preview(ORG_ID, MANAGER_ID, EVENT_ID);
    assertThat(defaultPreview.platformFeeRateBp()).isEqualTo(500);
    assertThat(defaultPreview.platformFeeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
    assertThat(defaultPreview.platformFeeLocked()).isFalse();
    assertThat(defaultPreview.ticketTypes().getFirst().listPrice().platformFee())
        .isEqualTo(25_000L);
    assertThat(defaultPreview.ticketTypes().getFirst().listPrice().netAmount()).isEqualTo(465_000L);

    service.createOverride(
        ADMIN_ID,
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(350)
            .reason("Organization tier discount")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build());

    FeePreviewResponse orgPreview = feePreviewService.preview(ORG_ID, MANAGER_ID, EVENT_ID);
    assertThat(orgPreview.platformFeeRateBp()).isEqualTo(350);
    assertThat(orgPreview.platformFeeSource()).isEqualTo(FeeSource.ORGANIZATION_OVERRIDE);
    assertThat(orgPreview.platformFeeLocked()).isFalse();
    assertThat(orgPreview.ticketTypes().getFirst().listPrice().platformFee()).isEqualTo(17_500L);
    assertThat(orgPreview.ticketTypes().getFirst().listPrice().netAmount()).isEqualTo(472_500L);

    service.createOverride(
        ADMIN_ID,
        CreateFeeRateOverrideRequest.builder()
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(250)
            .reason("Flagship event special rate")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build());

    FeePreviewResponse eventPreview = feePreviewService.preview(ORG_ID, MANAGER_ID, EVENT_ID);
    assertThat(eventPreview.platformFeeRateBp()).isEqualTo(250);
    assertThat(eventPreview.platformFeeSource()).isEqualTo(FeeSource.EVENT_OVERRIDE);
    assertThat(eventPreview.platformFeeLocked()).isFalse();
    assertThat(eventPreview.ticketTypes().getFirst().listPrice().platformFee()).isEqualTo(12_500L);
    assertThat(eventPreview.ticketTypes().getFirst().listPrice().netAmount()).isEqualTo(477_500L);

    currentEvent.setFirstApprovedAt(Instant.now());
    currentEvent.setFeeLockedAt(Instant.now());
    currentEvent.setFeeRateBp(250);
    currentEvent.setFeeSource(FeeSource.EVENT_OVERRIDE);

    service.updateDefaultFeeRate(
        ADMIN_ID,
        UpdateDefaultFeeRateRequest.builder()
            .defaultFeeRateBp(800)
            .gatewayPaymentFeeRateBp(200)
            .build());

    FeePreviewResponse lockedPreview = feePreviewService.preview(ORG_ID, MANAGER_ID, EVENT_ID);
    assertThat(lockedPreview.platformFeeLocked()).isTrue();
    assertThat(lockedPreview.platformFeeRateBp()).isEqualTo(250);
    assertThat(lockedPreview.platformFeeSource()).isEqualTo(FeeSource.EVENT_OVERRIDE);
    assertThat(lockedPreview.ticketTypes().getFirst().listPrice().platformFee()).isEqualTo(12_500L);
  }

  @Test
  @DisplayName("updateSystemParametersValidatesRangesAndUpsertsDocument")
  void updateSystemParametersValidatesRangesAndUpsertsDocument() {
    SystemParametersResponse defaults = service.getSystemParameters();
    assertThat(defaults.reservationTtlSeconds()).isEqualTo(900);
    assertThat(defaults.maxTicketsPerOrderDefault()).isEqualTo(10);
    assertThat(defaults.waitingRoomThreshold()).isEqualTo(5000);
    assertThat(defaults.checkinWindowBeforeMinutes()).isEqualTo(120);
    assertThat(defaults.checkinWindowAfterMinutes()).isEqualTo(60);
    assertThat(defaults.updatedBy()).isNull();

    UpdateSystemParametersRequest validRequest =
        UpdateSystemParametersRequest.builder()
            .reservationTtlSeconds(600)
            .maxTicketsPerOrderDefault(6)
            .waitingRoomThreshold(2500)
            .checkinWindowBeforeMinutes(90)
            .checkinWindowAfterMinutes(45)
            .build();

    SystemParametersResponse updated = service.updateSystemParameters(ADMIN_ID, validRequest);
    assertThat(updated.reservationTtlSeconds()).isEqualTo(600);
    assertThat(updated.maxTicketsPerOrderDefault()).isEqualTo(6);
    assertThat(updated.waitingRoomThreshold()).isEqualTo(2500);
    assertThat(updated.checkinWindowBeforeMinutes()).isEqualTo(90);
    assertThat(updated.checkinWindowAfterMinutes()).isEqualTo(45);
    assertThat(updated.updatedBy()).isEqualTo(ADMIN_ID.toString());
    assertThat(updated.updatedAt()).isNotNull();

    UpdateSystemParametersRequest invalidTtl =
        UpdateSystemParametersRequest.builder()
            .reservationTtlSeconds(30)
            .maxTicketsPerOrderDefault(10)
            .waitingRoomThreshold(5000)
            .checkinWindowBeforeMinutes(120)
            .checkinWindowAfterMinutes(60)
            .build();

    assertThatThrownBy(() -> service.updateSystemParameters(ADMIN_ID, invalidTtl))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE);

    UpdateSystemParametersRequest invalidWaitingRoom =
        UpdateSystemParametersRequest.builder()
            .reservationTtlSeconds(900)
            .maxTicketsPerOrderDefault(10)
            .waitingRoomThreshold(50)
            .checkinWindowBeforeMinutes(120)
            .checkinWindowAfterMinutes(60)
            .build();

    assertThatThrownBy(() -> service.updateSystemParameters(ADMIN_ID, invalidWaitingRoom))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("updateDefaultFeeRateRecordsOnePlatformHistoryRow")
  void updateDefaultFeeRateRecordsOnePlatformHistoryRow() {
    service.updateDefaultFeeRate(
        ADMIN_ID, UpdateDefaultFeeRateRequest.builder().defaultFeeRateBp(450).build());

    assertThat(fakeChangeRepo.changes).hasSize(1);
    PlatformConfigChange change = fakeChangeRepo.changes.getFirst();
    assertThat(change.getGroup()).isEqualTo("FEE_RATE");
    assertThat(change.getScope()).isEqualTo(PlatformConfigChange.Scope.PLATFORM);
    assertThat(change.getTargetId()).isNull();
    assertThat(change.getKey()).isEqualTo("defaultFeeRateBp");
    assertThat(change.getPreviousValue()).isEqualTo(500);
    assertThat(change.getNewValue()).isEqualTo(450);
    assertThat(change.getNote()).isNull();
    assertThat(change.getActorAccountId()).isEqualTo(ADMIN_ID);
    assertThat(change.getActorName()).isNull();
  }

  @Test
  @DisplayName("savingTheSameDefaultFeeRateWritesNoHistory")
  void savingTheSameDefaultFeeRateWritesNoHistory() {
    UpdateDefaultFeeRateRequest request =
        UpdateDefaultFeeRateRequest.builder().defaultFeeRateBp(450).build();

    service.updateDefaultFeeRate(ADMIN_ID, request);
    service.updateDefaultFeeRate(ADMIN_ID, request);

    assertThat(fakeChangeRepo.changes).hasSize(1);
  }

  @Test
  @DisplayName("changingOnlyTheGatewayFeeWritesOneGatewayHistoryRow")
  void changingOnlyTheGatewayFeeWritesOneGatewayHistoryRow() {
    service.updateDefaultFeeRate(
        ADMIN_ID,
        UpdateDefaultFeeRateRequest.builder()
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(250)
            .build());

    assertThat(fakeChangeRepo.changes).hasSize(1);
    PlatformConfigChange change = fakeChangeRepo.changes.getFirst();
    assertThat(change.getScope()).isEqualTo(PlatformConfigChange.Scope.PLATFORM);
    assertThat(change.getTargetId()).isNull();
    assertThat(change.getKey()).isEqualTo("gatewayPaymentFeeRateBp");
    assertThat(change.getPreviousValue()).isEqualTo(200);
    assertThat(change.getNewValue()).isEqualTo(250);
  }

  @Test
  @DisplayName("createOverrideWritesOrganizationHistoryRow")
  void createOverrideWritesOrganizationHistoryRow() {
    FeeRateOverrideResponse created =
        service.createOverride(
            ADMIN_ID,
            CreateFeeRateOverrideRequest.builder()
                .scope(FeeRateOverride.Scope.ORGANIZATION)
                .targetId(ORG_ID)
                .feeRateBp(400)
                .reason("Partner promotion")
                .effectiveFrom(Instant.now().minusSeconds(60))
                .build());

    assertThat(created.feeRateBp()).isEqualTo(400);
    assertThat(fakeChangeRepo.changes).hasSize(1);
    PlatformConfigChange change = fakeChangeRepo.changes.getFirst();
    assertThat(change.getGroup()).isEqualTo("FEE_RATE");
    assertThat(change.getScope()).isEqualTo(PlatformConfigChange.Scope.ORGANIZATION);
    assertThat(change.getTargetId()).isEqualTo(ORG_ID);
    assertThat(change.getKey()).isEqualTo("feeRateBp");
    assertThat(change.getPreviousValue()).isNull();
    assertThat(change.getNewValue()).isEqualTo(400);
    assertThat(change.getNote()).isEqualTo("Partner promotion");
    assertThat(change.getActorAccountId()).isEqualTo(ADMIN_ID);
  }

  @Test
  @DisplayName("updateOverrideRecordsRateChangeAndIgnoresReasonOnlyEdit")
  void updateOverrideRecordsRateChangeAndIgnoresReasonOnlyEdit() {
    FeeRateOverrideResponse created =
        service.createOverride(
            ADMIN_ID,
            CreateFeeRateOverrideRequest.builder()
                .scope(FeeRateOverride.Scope.ORGANIZATION)
                .targetId(ORG_ID)
                .feeRateBp(400)
                .reason("Partner promotion")
                .effectiveFrom(Instant.now().minusSeconds(60))
                .build());

    service.updateOverride(
        ADMIN_ID,
        created.id(),
        UpdateFeeRateOverrideRequest.builder()
            .feeRateBp(350)
            .reason("Partner promotion renewed")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build());

    assertThat(fakeChangeRepo.changes).hasSize(2);
    PlatformConfigChange changed = fakeChangeRepo.changes.getLast();
    assertThat(changed.getScope()).isEqualTo(PlatformConfigChange.Scope.ORGANIZATION);
    assertThat(changed.getTargetId()).isEqualTo(ORG_ID);
    assertThat(changed.getKey()).isEqualTo("feeRateBp");
    assertThat(changed.getPreviousValue()).isEqualTo(400);
    assertThat(changed.getNewValue()).isEqualTo(350);
    assertThat(changed.getNote()).isEqualTo("Partner promotion renewed");

    service.updateOverride(
        ADMIN_ID,
        created.id(),
        UpdateFeeRateOverrideRequest.builder()
            .feeRateBp(350)
            .reason("Reason only edit")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build());

    assertThat(fakeChangeRepo.changes).hasSize(2);
  }

  @Test
  @DisplayName("deleteOverrideKeepsHistoryTraceWithNullNewValue")
  void deleteOverrideKeepsHistoryTraceWithNullNewValue() {
    FeeRateOverrideResponse created =
        service.createOverride(
            ADMIN_ID,
            CreateFeeRateOverrideRequest.builder()
                .scope(FeeRateOverride.Scope.ORGANIZATION)
                .targetId(ORG_ID)
                .feeRateBp(400)
                .reason("Partner promotion")
                .effectiveFrom(Instant.now().minusSeconds(60))
                .build());

    service.updateOverride(
        ADMIN_ID,
        created.id(),
        UpdateFeeRateOverrideRequest.builder()
            .feeRateBp(350)
            .reason("Partner promotion renewed")
            .effectiveFrom(Instant.now().minusSeconds(60))
            .build());

    service.deleteOverride(ADMIN_ID, created.id());

    assertThat(fakeChangeRepo.changes).hasSize(3);
    PlatformConfigChange deleted = fakeChangeRepo.changes.getLast();
    assertThat(deleted.getScope()).isEqualTo(PlatformConfigChange.Scope.ORGANIZATION);
    assertThat(deleted.getTargetId()).isEqualTo(ORG_ID);
    assertThat(deleted.getKey()).isEqualTo("feeRateBp");
    assertThat(deleted.getPreviousValue()).isEqualTo(350);
    assertThat(deleted.getNewValue()).isNull();
    assertThat(deleted.getNote()).isNull();

    PageResponse<FeeRateChangeResponse> history =
        service.listFeeRateHistory(
            new FeeRateChangeQuery(PlatformConfigChange.Scope.ORGANIZATION, ORG_ID));
    assertThat(history.getTotalElements()).isEqualTo(3);
    assertThat(history.getContent())
        .anySatisfy(
            entry -> {
              assertThat(entry.previousValue()).isEqualTo(350);
              assertThat(entry.newValue()).isNull();
              assertThat(entry.note()).isNull();
            });
  }

  @Test
  @DisplayName("invalidGatewayFeeWritesNoHistory")
  void invalidGatewayFeeWritesNoHistory() {
    assertThatThrownBy(
            () ->
                service.updateDefaultFeeRate(
                    ADMIN_ID,
                    UpdateDefaultFeeRateRequest.builder()
                        .defaultFeeRateBp(450)
                        .gatewayPaymentFeeRateBp(10_001)
                        .build()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);

    assertThat(fakeChangeRepo.changes).isEmpty();
    assertThat(fakeConfigRepo.configs.get("FINANCE_DEFAULTS").getDefaultFeeRateBp()).isEqualTo(500);
  }

  @Test
  @DisplayName("feeRateHistoryIsNewestFirstAndPaginated")
  void feeRateHistoryIsNewestFirstAndPaginated() {
    Instant base = Instant.parse("2026-11-20T10:00:00Z");
    fakeChangeRepo.changes.add(
        feeChange(
            base, PlatformConfigChange.Scope.PLATFORM, null, "defaultFeeRateBp", null, 500, null));
    fakeChangeRepo.changes.add(
        feeChange(
            base.plusSeconds(60),
            PlatformConfigChange.Scope.PLATFORM,
            null,
            "defaultFeeRateBp",
            500,
            450,
            null));
    fakeChangeRepo.changes.add(
        feeChange(
            base.plusSeconds(120),
            PlatformConfigChange.Scope.ORGANIZATION,
            ORG_ID,
            "feeRateBp",
            null,
            400,
            "Partner promotion"));

    FeeRateChangeQuery firstPageQuery = new FeeRateChangeQuery(null, null);
    firstPageQuery.setPage(0);
    firstPageQuery.setSize(2);
    PageResponse<FeeRateChangeResponse> firstPage = service.listFeeRateHistory(firstPageQuery);

    Sort sort = fakeChangeRepo.lastPageable.getSort();
    assertThat(sort.getOrderFor("occurredAt")).isEqualTo(Sort.Order.desc("occurredAt"));
    assertThat(sort.getOrderFor("id")).isEqualTo(Sort.Order.asc("id"));

    assertThat(firstPage.getTotalElements()).isEqualTo(3);
    assertThat(firstPage.getTotalPages()).isEqualTo(2);
    assertThat(firstPage.getContent()).hasSize(2);
    assertThat(firstPage.getContent().getFirst().newValue()).isEqualTo(400);
    assertThat(firstPage.getContent().getFirst().actor().accountId()).isEqualTo(ADMIN_ID);
    assertThat(firstPage.getContent().getFirst().actor().name()).isNull();

    FeeRateChangeQuery secondPageQuery = new FeeRateChangeQuery(null, null);
    secondPageQuery.setPage(1);
    secondPageQuery.setSize(2);
    PageResponse<FeeRateChangeResponse> secondPage = service.listFeeRateHistory(secondPageQuery);

    assertThat(secondPage.getContent()).hasSize(1);
    assertThat(secondPage.getContent().getFirst().previousValue()).isNull();
    assertThat(secondPage.getContent().getFirst().newValue()).isEqualTo(500);
  }

  @Test
  @DisplayName("feeRateHistoryFiltersByScopeAndTarget")
  void feeRateHistoryFiltersByScopeAndTarget() {
    Instant base = Instant.parse("2026-11-20T10:00:00Z");
    fakeChangeRepo.changes.add(
        feeChange(
            base, PlatformConfigChange.Scope.PLATFORM, null, "defaultFeeRateBp", null, 500, null));
    fakeChangeRepo.changes.add(
        feeChange(
            base.plusSeconds(60),
            PlatformConfigChange.Scope.ORGANIZATION,
            ORG_ID,
            "feeRateBp",
            null,
            400,
            "Partner promotion"));
    fakeChangeRepo.changes.add(
        feeChange(
            base.plusSeconds(120),
            PlatformConfigChange.Scope.EVENT,
            EVENT_ID,
            "feeRateBp",
            null,
            250,
            "Event override"));

    PageResponse<FeeRateChangeResponse> eventHistory =
        service.listFeeRateHistory(new FeeRateChangeQuery(PlatformConfigChange.Scope.EVENT, null));
    assertThat(eventHistory.getContent()).hasSize(1);
    assertThat(eventHistory.getContent().getFirst().targetId()).isEqualTo(EVENT_ID);
    assertThat(eventHistory.getContent().getFirst().scope())
        .isEqualTo(PlatformConfigChange.Scope.EVENT);

    PageResponse<FeeRateChangeResponse> organizationHistory =
        service.listFeeRateHistory(new FeeRateChangeQuery(null, ORG_ID));
    assertThat(organizationHistory.getContent()).hasSize(1);
    assertThat(organizationHistory.getContent().getFirst().targetId()).isEqualTo(ORG_ID);

    PageResponse<FeeRateChangeResponse> eventTargetHistory =
        service.listFeeRateHistory(
            new FeeRateChangeQuery(PlatformConfigChange.Scope.EVENT, EVENT_ID));
    assertThat(eventTargetHistory.getContent()).hasSize(1);
    assertThat(eventTargetHistory.getContent().getFirst().key()).isEqualTo("feeRateBp");
  }

  @Test
  @DisplayName("feeRateHistoryIsEmptyBeforeAnyChange")
  void feeRateHistoryIsEmptyBeforeAnyChange() {
    PageResponse<FeeRateChangeResponse> history =
        service.listFeeRateHistory(new FeeRateChangeQuery(null, null));

    assertThat(history.getContent()).isEmpty();
    assertThat(history.getTotalElements()).isZero();
    assertThat(history.getTotalPages()).isZero();
  }

  @Test
  @DisplayName("feeRateWritesJoinTheCatalogTransaction")
  void feeRateWritesJoinTheCatalogTransaction() throws NoSuchMethodException {
    Transactional updateDefault =
        AdminFeeAndParameterServiceImpl.class
            .getMethod("updateDefaultFeeRate", UUID.class, UpdateDefaultFeeRateRequest.class)
            .getAnnotation(Transactional.class);
    Transactional create =
        AdminFeeAndParameterServiceImpl.class
            .getMethod("createOverride", UUID.class, CreateFeeRateOverrideRequest.class)
            .getAnnotation(Transactional.class);
    Transactional update =
        AdminFeeAndParameterServiceImpl.class
            .getMethod(
                "updateOverride", UUID.class, String.class, UpdateFeeRateOverrideRequest.class)
            .getAnnotation(Transactional.class);
    Transactional delete =
        AdminFeeAndParameterServiceImpl.class
            .getMethod("deleteOverride", UUID.class, String.class)
            .getAnnotation(Transactional.class);

    assertThat(updateDefault.value()).isEqualTo("catalogTransactionManager");
    assertThat(create.value()).isEqualTo("catalogTransactionManager");
    assertThat(update.value()).isEqualTo("catalogTransactionManager");
    assertThat(delete.value()).isEqualTo("catalogTransactionManager");
  }

  @Test
  @DisplayName("historyWriteFailurePropagatesSoTheCatalogTransactionRollsBack")
  void historyWriteFailurePropagatesSoTheCatalogTransactionRollsBack() {
    fakeChangeRepo.failOnSave = true;

    assertThatThrownBy(
            () ->
                service.updateDefaultFeeRate(
                    ADMIN_ID, UpdateDefaultFeeRateRequest.builder().defaultFeeRateBp(450).build()))
        .isInstanceOf(IllegalStateException.class)
        .hasMessage("change store unavailable");
  }

  private PlatformConfigChange feeChange(
      Instant occurredAt,
      PlatformConfigChange.Scope scope,
      UUID targetId,
      String key,
      Integer previousValue,
      Integer newValue,
      String note) {
    return PlatformConfigChange.builder()
        .id(new ObjectId())
        .group("FEE_RATE")
        .scope(scope)
        .targetId(targetId)
        .key(key)
        .previousValue(previousValue)
        .newValue(newValue)
        .note(note)
        .actorAccountId(ADMIN_ID)
        .occurredAt(occurredAt)
        .build();
  }

  static class FakePlatformConfigRepository {
    Map<String, PlatformConfig> configs = new HashMap<>();

    PlatformConfigRepository createProxy() {
      return (PlatformConfigRepository)
          Proxy.newProxyInstance(
              PlatformConfigRepository.class.getClassLoader(),
              new Class<?>[] {PlatformConfigRepository.class},
              (proxy, method, args) -> {
                String name = method.getName();
                if ("findByKey".equals(name)) {
                  String key = (String) args[0];
                  return Optional.ofNullable(configs.get(key));
                }
                if ("save".equals(name)) {
                  PlatformConfig cfg = (PlatformConfig) args[0];
                  if (cfg.getId() == null) {
                    cfg.setId(new ObjectId());
                  }
                  configs.put(cfg.getKey(), cfg);
                  return cfg;
                }
                return null;
              });
    }
  }

  static class FakePlatformConfigChangeRepository {
    List<PlatformConfigChange> changes = new ArrayList<>();
    Pageable lastPageable;
    boolean failOnSave;

    PlatformConfigChangeRepository createProxy() {
      return (PlatformConfigChangeRepository)
          Proxy.newProxyInstance(
              PlatformConfigChangeRepository.class.getClassLoader(),
              new Class<?>[] {PlatformConfigChangeRepository.class},
              (proxy, method, args) -> {
                String name = method.getName();
                if ("save".equals(name)) {
                  failIfConfigured();
                  PlatformConfigChange change = (PlatformConfigChange) args[0];
                  if (change.getId() == null) {
                    change.setId(new ObjectId());
                  }
                  changes.add(change);
                  return change;
                }
                if ("saveAll".equals(name)) {
                  failIfConfigured();
                  List<PlatformConfigChange> saved = new ArrayList<>();
                  for (PlatformConfigChange change : (Iterable<PlatformConfigChange>) args[0]) {
                    if (change.getId() == null) {
                      change.setId(new ObjectId());
                    }
                    changes.add(change);
                    saved.add(change);
                  }
                  return saved;
                }
                if ("findByGroup".equals(name)) {
                  String group = (String) args[0];
                  return page((Pageable) args[1], change -> group.equals(change.getGroup()));
                }
                if ("findByGroupAndScope".equals(name)) {
                  String group = (String) args[0];
                  PlatformConfigChange.Scope scope = (PlatformConfigChange.Scope) args[1];
                  return page(
                      (Pageable) args[2],
                      change -> group.equals(change.getGroup()) && scope == change.getScope());
                }
                if ("findByGroupAndTargetId".equals(name)) {
                  String group = (String) args[0];
                  UUID targetId = (UUID) args[1];
                  return page(
                      (Pageable) args[2],
                      change ->
                          group.equals(change.getGroup()) && targetId.equals(change.getTargetId()));
                }
                if ("findByGroupAndScopeAndTargetId".equals(name)) {
                  String group = (String) args[0];
                  PlatformConfigChange.Scope scope = (PlatformConfigChange.Scope) args[1];
                  UUID targetId = (UUID) args[2];
                  return page(
                      (Pageable) args[3],
                      change ->
                          group.equals(change.getGroup())
                              && scope == change.getScope()
                              && targetId.equals(change.getTargetId()));
                }
                return null;
              });
    }

    private void failIfConfigured() {
      if (failOnSave) {
        throw new IllegalStateException("change store unavailable");
      }
    }

    private PageImpl<PlatformConfigChange> page(
        Pageable pageable, Predicate<PlatformConfigChange> filter) {
      lastPageable = pageable;
      List<PlatformConfigChange> sorted =
          changes.stream()
              .filter(filter)
              .sorted(
                  Comparator.comparing(PlatformConfigChange::getOccurredAt)
                      .reversed()
                      .thenComparing(change -> change.getId().toHexString()))
              .toList();
      int from = (int) Math.min(pageable.getOffset(), sorted.size());
      int to = Math.min(from + pageable.getPageSize(), sorted.size());
      return new PageImpl<>(sorted.subList(from, to), pageable, sorted.size());
    }
  }

  static class FakeFeeRateOverrideRepository {
    List<FeeRateOverride> overrides = new ArrayList<>();

    FeeRateOverrideRepository createProxy() {
      return (FeeRateOverrideRepository)
          Proxy.newProxyInstance(
              FeeRateOverrideRepository.class.getClassLoader(),
              new Class<?>[] {FeeRateOverrideRepository.class},
              (proxy, method, args) -> {
                String name = method.getName();
                if ("save".equals(name)) {
                  FeeRateOverride entity = (FeeRateOverride) args[0];
                  if (entity.getId() == null) {
                    entity.setId(new ObjectId());
                  }
                  overrides.removeIf(item -> entity.getId().equals(item.getId()));
                  overrides.add(entity);
                  return entity;
                }
                if ("findByIdAndDeletedAtIsNull".equals(name)) {
                  ObjectId id = (ObjectId) args[0];
                  return overrides.stream()
                      .filter(o -> id.equals(o.getId()) && o.getDeletedAt() == null)
                      .findFirst();
                }
                if ("existsByScopeAndTargetIdAndDeletedAtIsNull".equals(name)) {
                  FeeRateOverride.Scope scope = (FeeRateOverride.Scope) args[0];
                  UUID targetId = (UUID) args[1];
                  return overrides.stream()
                      .anyMatch(
                          o ->
                              o.getScope() == scope
                                  && targetId.equals(o.getTargetId())
                                  && o.getDeletedAt() == null);
                }
                if ("findByScopeAndTargetIdAndDeletedAtIsNull".equals(name) && args.length == 2) {
                  FeeRateOverride.Scope scope = (FeeRateOverride.Scope) args[0];
                  UUID targetId = (UUID) args[1];
                  return overrides.stream()
                      .filter(
                          o ->
                              o.getScope() == scope
                                  && targetId.equals(o.getTargetId())
                                  && o.getDeletedAt() == null)
                      .toList();
                }
                if ("findByScopeAndTargetIdAndDeletedAtIsNull".equals(name) && args.length == 3) {
                  FeeRateOverride.Scope scope = (FeeRateOverride.Scope) args[0];
                  UUID targetId = (UUID) args[1];
                  Pageable pageable = (Pageable) args[2];
                  List<FeeRateOverride> matched =
                      overrides.stream()
                          .filter(
                              o ->
                                  o.getScope() == scope
                                      && targetId.equals(o.getTargetId())
                                      && o.getDeletedAt() == null)
                          .toList();
                  return new PageImpl<>(matched, pageable, matched.size());
                }
                if ("findByScopeAndDeletedAtIsNull".equals(name)) {
                  FeeRateOverride.Scope scope = (FeeRateOverride.Scope) args[0];
                  Pageable pageable = (Pageable) args[1];
                  List<FeeRateOverride> matched =
                      overrides.stream()
                          .filter(o -> o.getScope() == scope && o.getDeletedAt() == null)
                          .toList();
                  return new PageImpl<>(matched, pageable, matched.size());
                }
                if ("findByTargetIdAndDeletedAtIsNull".equals(name)) {
                  UUID targetId = (UUID) args[0];
                  Pageable pageable = (Pageable) args[1];
                  List<FeeRateOverride> matched =
                      overrides.stream()
                          .filter(o -> targetId.equals(o.getTargetId()) && o.getDeletedAt() == null)
                          .toList();
                  return new PageImpl<>(matched, pageable, matched.size());
                }
                if ("findByDeletedAtIsNull".equals(name)) {
                  Pageable pageable = (Pageable) args[0];
                  List<FeeRateOverride> matched =
                      overrides.stream().filter(o -> o.getDeletedAt() == null).toList();
                  return new PageImpl<>(matched, pageable, matched.size());
                }
                return null;
              });
    }
  }

  static class FakeEventRepository {
    Map<UUID, Event> events = new HashMap<>();

    EventRepository createProxy() {
      return (EventRepository)
          Proxy.newProxyInstance(
              EventRepository.class.getClassLoader(),
              new Class<?>[] {EventRepository.class},
              (proxy, method, args) -> {
                String name = method.getName();
                if ("findByIdAndDeletedAtIsNull".equals(name)) {
                  UUID id = (UUID) args[0];
                  Event event = events.get(id);
                  if (event != null && event.getDeletedAt() == null) {
                    return Optional.of(event);
                  }
                  return Optional.empty();
                }
                return null;
              });
    }
  }
}
