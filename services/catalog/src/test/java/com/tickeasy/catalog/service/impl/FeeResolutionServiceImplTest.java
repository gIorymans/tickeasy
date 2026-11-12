package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.FeeRateOverrideRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.FeeResolutionService.ResolvedFee;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class FeeResolutionServiceImplTest {

  private static final UUID ORG_ID = UUID.randomUUID();
  private static final UUID EVENT_ID = UUID.randomUUID();
  private static final Instant NOW = Instant.parse("2026-06-01T10:00:00Z");

  private FakePlatformConfigRepository fakeConfigRepo;
  private FakeFeeRateOverrideRepository fakeOverrideRepo;
  private FeeResolutionServiceImpl feeResolutionService;

  @BeforeEach
  void setUp() {
    fakeConfigRepo = new FakePlatformConfigRepository();
    fakeOverrideRepo = new FakeFeeRateOverrideRepository();
    feeResolutionService =
        new FeeResolutionServiceImpl(fakeConfigRepo.createProxy(), fakeOverrideRepo.createProxy());

    fakeConfigRepo.config =
        PlatformConfig.builder()
            .key("FINANCE_DEFAULTS")
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(200)
            .build();
  }

  @Test
  @DisplayName("Should use EVENT_OVERRIDE when active, taking precedence over org and default")
  void shouldUseEventOverrideWhenActive() {
    Event event = Event.builder().id(EVENT_ID).orgId(ORG_ID).build();

    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(400)
            .effectiveFrom(NOW.minusSeconds(86400))
            .effectiveTo(NOW.plusSeconds(86400))
            .build());

    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(300)
            .effectiveFrom(NOW.minusSeconds(86400))
            .effectiveTo(NOW.plusSeconds(86400))
            .build());

    ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, NOW);

    assertThat(resolved.feeRateBp()).isEqualTo(300);
    assertThat(resolved.feeSource()).isEqualTo(FeeSource.EVENT_OVERRIDE);
    assertThat(resolved.gatewayPaymentFeeRateBp()).isEqualTo(200);
  }

  @Test
  @DisplayName("Should use ORGANIZATION_OVERRIDE when no event override exists")
  void shouldUseOrgOverrideWhenNoEventOverride() {
    Event event = Event.builder().id(EVENT_ID).orgId(ORG_ID).build();

    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(350)
            .effectiveFrom(NOW.minusSeconds(3600))
            .effectiveTo(null)
            .build());

    ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, NOW);

    assertThat(resolved.feeRateBp()).isEqualTo(350);
    assertThat(resolved.feeSource()).isEqualTo(FeeSource.ORGANIZATION_OVERRIDE);
    assertThat(resolved.gatewayPaymentFeeRateBp()).isEqualTo(200);
  }

  @Test
  @DisplayName("Should use PLATFORM_DEFAULT when no overrides exist")
  void shouldUsePlatformDefaultWhenNoOverrides() {
    Event event = Event.builder().id(EVENT_ID).orgId(ORG_ID).build();

    ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, NOW);

    assertThat(resolved.feeRateBp()).isEqualTo(500);
    assertThat(resolved.feeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
    assertThat(resolved.gatewayPaymentFeeRateBp()).isEqualTo(200);
  }

  @Test
  @DisplayName("Should ignore expired, future, or soft-deleted overrides")
  void shouldIgnoreInactiveOverrides() {
    Event event = Event.builder().id(EVENT_ID).orgId(ORG_ID).build();

    // Expired event override
    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(100)
            .effectiveFrom(NOW.minusSeconds(86400 * 2))
            .effectiveTo(NOW.minusSeconds(86400))
            .build());

    // Future org override
    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG_ID)
            .feeRateBp(200)
            .effectiveFrom(NOW.plusSeconds(3600))
            .effectiveTo(NOW.plusSeconds(86400))
            .build());

    // Soft-deleted event override
    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(250)
            .effectiveFrom(NOW.minusSeconds(3600))
            .effectiveTo(NOW.plusSeconds(3600))
            .deletedAt(NOW.minusSeconds(60))
            .build());

    ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, NOW);

    assertThat(resolved.feeRateBp()).isEqualTo(500);
    assertThat(resolved.feeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
  }

  @Test
  @DisplayName("Should keep locked fee and fee source regardless of overrides or default changes")
  void shouldRetainLockedFee() {
    Event event =
        Event.builder()
            .id(EVENT_ID)
            .orgId(ORG_ID)
            .feeRateBp(250)
            .feeSource(FeeSource.ORGANIZATION_OVERRIDE)
            .feeLockedAt(NOW.minusSeconds(86400))
            .build();

    // Add active event override that would otherwise take precedence
    fakeOverrideRepo.overrides.add(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.EVENT)
            .targetId(EVENT_ID)
            .feeRateBp(100)
            .effectiveFrom(NOW.minusSeconds(3600))
            .build());

    // Change platform default
    fakeConfigRepo.config.setDefaultFeeRateBp(999);

    ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, NOW);

    assertThat(resolved.feeRateBp()).isEqualTo(250);
    assertThat(resolved.feeSource()).isEqualTo(FeeSource.ORGANIZATION_OVERRIDE);
    assertThat(resolved.gatewayPaymentFeeRateBp()).isEqualTo(200);
  }

  @Test
  @DisplayName("Should throw CATALOG_FINANCE_CONFIG_UNAVAILABLE when configuration is missing")
  void shouldThrowWhenFinanceConfigUnavailable() {
    Event event = Event.builder().id(EVENT_ID).orgId(ORG_ID).build();
    fakeConfigRepo.config = null;

    assertThatThrownBy(() -> feeResolutionService.resolveEffectiveFee(event, NOW))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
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

  static class FakeFeeRateOverrideRepository {
    List<FeeRateOverride> overrides = new ArrayList<>();

    FeeRateOverrideRepository createProxy() {
      return (FeeRateOverrideRepository)
          Proxy.newProxyInstance(
              FeeRateOverrideRepository.class.getClassLoader(),
              new Class<?>[] {FeeRateOverrideRepository.class},
              (proxy, method, args) -> {
                if ("findByScopeAndTargetIdAndDeletedAtIsNull".equals(method.getName())) {
                  FeeRateOverride.Scope scope = (FeeRateOverride.Scope) args[0];
                  UUID targetId = (UUID) args[1];
                  return overrides.stream()
                      .filter(o -> o.getScope() == scope && targetId.equals(o.getTargetId()))
                      .filter(o -> o.getDeletedAt() == null)
                      .toList();
                }
                return null;
              });
    }
  }
}
