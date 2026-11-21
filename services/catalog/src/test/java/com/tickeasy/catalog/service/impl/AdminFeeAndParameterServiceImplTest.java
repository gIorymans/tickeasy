package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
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
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.FeeRateOverrideRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

class AdminFeeAndParameterServiceImplTest {

  private static final UUID ADMIN_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000099");
  private static final UUID ORG_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000010");
  private static final UUID MANAGER_ID = UUID.fromString("0195f8b0-0000-7000-8000-000000000001");
  private static final UUID EVENT_ID = UUID.fromString("0195f8b0-1234-7000-8000-000000000001");
  private static final ObjectId LEGACY_SEED_OBJECT_ID = new ObjectId("000000000000000000000000");

  private FakePlatformConfigRepository fakeConfigRepo;
  private FakeFeeRateOverrideRepository fakeOverrideRepo;
  private FakeEventRepository fakeEventRepo;
  private AdminFeeAndParameterServiceImpl service;
  private FeePreviewServiceImpl feePreviewService;
  private Event currentEvent;

  @BeforeEach
  void setUp() {
    fakeConfigRepo = new FakePlatformConfigRepository();
    fakeOverrideRepo = new FakeFeeRateOverrideRepository();
    fakeEventRepo = new FakeEventRepository();

    PlatformConfigRepository configProxy = fakeConfigRepo.createProxy();
    FeeRateOverrideRepository overrideProxy = fakeOverrideRepo.createProxy();
    EventRepository eventProxy = fakeEventRepo.createProxy();

    service = new AdminFeeAndParameterServiceImpl(configProxy, overrideProxy, eventProxy);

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
            .settlementAfterDays(5)
            .payoutDueDays(7)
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
    // 1. Before any admin update, updatedBy falls back to legacy ObjectId hex string
    DefaultFeeRateResponse initial = service.getDefaultFeeRate();
    assertThat(initial.defaultFeeRateBp()).isEqualTo(500);
    assertThat(initial.gatewayPaymentFeeRateBp()).isEqualTo(200);
    assertThat(initial.updatedBy()).isEqualTo(LEGACY_SEED_OBJECT_ID.toHexString());

    // 2. Update default fee rate and gateway fee rate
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

    // Verify PlatformConfig entity preserves legacy ObjectId field while setting updatedByUserId
    PlatformConfig persisted = fakeConfigRepo.configs.get("FINANCE_DEFAULTS");
    assertThat(persisted.getUpdatedBy()).isEqualTo(LEGACY_SEED_OBJECT_ID);
    assertThat(persisted.getUpdatedByUserId()).isEqualTo(ADMIN_ID);

    // 3. Reject out-of-range fee rates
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

    // 4. Reject when FINANCE_DEFAULTS document is missing
    fakeConfigRepo.configs.remove("FINANCE_DEFAULTS");
    assertThatThrownBy(() -> service.getDefaultFeeRate())
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
  }

  @Test
  @DisplayName("createOverrideRejectsWhenEffectiveToIsNotAfterEffectiveFrom")
  void createOverrideRejectsWhenEffectiveToIsNotAfterEffectiveFrom() {
    Instant from = Instant.parse("2026-06-01T00:00:00Z");

    // Equal timestamps must be rejected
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

    // effectiveTo before effectiveFrom must be rejected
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

    // Duplicate active override for same (scope, targetId) must be rejected with 409
    assertThatThrownBy(() -> service.createOverride(ADMIN_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE);

    // List active overrides
    FeeRateOverrideListQuery query =
        new FeeRateOverrideListQuery(FeeRateOverride.Scope.ORGANIZATION, ORG_ID);
    PageResponse<FeeRateOverrideResponse> page = service.listOverrides(query);
    assertThat(page.getContent()).hasSize(1);
    assertThat(page.getContent().getFirst().id()).isEqualTo(created.id());

    // Soft-deleting the active override allows creating a new override for the same target
    service.deleteOverride(ADMIN_ID, created.id());
    assertThat(service.listOverrides(query).getContent()).isEmpty();

    FeeRateOverrideResponse recreated = service.createOverride(ADMIN_ID, request);
    assertThat(recreated.id()).isNotEqualTo(created.id());
  }

  @Test
  @DisplayName("createUpdateAndDeleteEventOverrideRejectWhenEventFeeIsAlreadyLocked")
  void createUpdateAndDeleteEventOverrideRejectWhenEventFeeIsAlreadyLocked() {
    // 1. While event is unlocked, creating and updating an EVENT override succeeds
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

    // 2. Lock the event fee (simulating first approval)
    currentEvent.setFirstApprovedAt(Instant.now());
    currentEvent.setFeeLockedAt(Instant.now());
    currentEvent.setFeeRateBp(200);
    currentEvent.setFeeSource(FeeSource.EVENT_OVERRIDE);

    // 3. Updating or deleting the override of a locked event must throw 409
    assertThatThrownBy(() -> service.updateOverride(ADMIN_ID, override.id(), updateRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);

    assertThatThrownBy(() -> service.deleteOverride(ADMIN_ID, override.id()))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);

    // 4. Creating an override on another locked event must also throw 409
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
    // 1. Default fee rate (500 bp = 5%, gateway 200 bp = 2%) on 500,000 VND ticket
    FeePreviewResponse defaultPreview = feePreviewService.preview(ORG_ID, MANAGER_ID, EVENT_ID);
    assertThat(defaultPreview.platformFeeRateBp()).isEqualTo(500);
    assertThat(defaultPreview.platformFeeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
    assertThat(defaultPreview.platformFeeLocked()).isFalse();
    assertThat(defaultPreview.ticketTypes().getFirst().listPrice().platformFee())
        .isEqualTo(25_000L);
    assertThat(defaultPreview.ticketTypes().getFirst().listPrice().netAmount()).isEqualTo(465_000L);

    // 2. Add ORGANIZATION override (350 bp = 3.5%)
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

    // 3. Add EVENT override (250 bp = 2.5%) -> takes precedence over ORGANIZATION_OVERRIDE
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

    // 4. Lock event fee at 250 bp (EVENT_OVERRIDE) and change default fee rate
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
    // 1. Before SYSTEM_PARAMETERS document exists in DB, defaults are returned
    SystemParametersResponse defaults = service.getSystemParameters();
    assertThat(defaults.reservationTtlSeconds()).isEqualTo(900);
    assertThat(defaults.maxTicketsPerOrderDefault()).isEqualTo(10);
    assertThat(defaults.waitingRoomThreshold()).isEqualTo(5000);
    assertThat(defaults.checkinWindowBeforeMinutes()).isEqualTo(120);
    assertThat(defaults.checkinWindowAfterMinutes()).isEqualTo(60);
    assertThat(defaults.updatedBy()).isNull();

    // 2. Upsert valid system parameters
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

    // 3. Reject out-of-range parameters
    UpdateSystemParametersRequest invalidTtl =
        UpdateSystemParametersRequest.builder()
            .reservationTtlSeconds(30) // < 60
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
            .waitingRoomThreshold(50) // < 100
            .checkinWindowBeforeMinutes(120)
            .checkinWindowAfterMinutes(60)
            .build();

    assertThatThrownBy(() -> service.updateSystemParameters(ADMIN_ID, invalidWaitingRoom))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE);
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
