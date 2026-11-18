package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.FeeRateOverrideRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Calculates effective event fees following the precedence: Locked Fee -> Event Override ->
 * Organization Override -> Platform Default.
 */
@Service
@RequiredArgsConstructor
public class FeeResolutionServiceImpl implements FeeResolutionService {

  private static final String FINANCE_DEFAULTS_KEY = "FINANCE_DEFAULTS";

  private final PlatformConfigRepository platformConfigRepository;
  private final FeeRateOverrideRepository feeRateOverrideRepository;

  @Override
  public ResolvedFee resolveEffectiveFee(Event event, Instant at) {
    PlatformConfig config = platformConfigRepository.findByKey(FINANCE_DEFAULTS_KEY).orElse(null);

    boolean locked =
        event != null && event.getFeeLockedAt() != null && event.getFeeRateBp() != null;

    if (config == null
        || config.getGatewayPaymentFeeRateBp() == null
        || (!locked && config.getDefaultFeeRateBp() == null)) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }

    int gatewayFee = config.getGatewayPaymentFeeRateBp();

    if (locked) {
      FeeSource lockedSource =
          event.getFeeSource() != null ? event.getFeeSource() : FeeSource.PLATFORM_DEFAULT;
      return new ResolvedFee(event.getFeeRateBp(), lockedSource, gatewayFee);
    }

    Instant effectiveInstant = at != null ? at : Instant.now();

    if (feeRateOverrideRepository != null && event != null) {
      // Priority 1: EVENT_OVERRIDE
      if (event.getId() != null) {
        List<FeeRateOverride> eventOverrides =
            feeRateOverrideRepository.findByScopeAndTargetIdAndDeletedAtIsNull(
                FeeRateOverride.Scope.EVENT, event.getId());
        Optional<FeeRateOverride> activeEvent =
            findActiveOverride(eventOverrides, effectiveInstant);
        if (activeEvent.isPresent()) {
          return new ResolvedFee(
              activeEvent.get().getFeeRateBp(), FeeSource.EVENT_OVERRIDE, gatewayFee);
        }
      }

      // Priority 2: ORGANIZATION_OVERRIDE
      if (event.getOrgId() != null) {
        List<FeeRateOverride> orgOverrides =
            feeRateOverrideRepository.findByScopeAndTargetIdAndDeletedAtIsNull(
                FeeRateOverride.Scope.ORGANIZATION, event.getOrgId());
        Optional<FeeRateOverride> activeOrg = findActiveOverride(orgOverrides, effectiveInstant);
        if (activeOrg.isPresent()) {
          return new ResolvedFee(
              activeOrg.get().getFeeRateBp(), FeeSource.ORGANIZATION_OVERRIDE, gatewayFee);
        }
      }
    }

    // Priority 3: PLATFORM_DEFAULT
    return new ResolvedFee(config.getDefaultFeeRateBp(), FeeSource.PLATFORM_DEFAULT, gatewayFee);
  }

  private Optional<FeeRateOverride> findActiveOverride(
      List<FeeRateOverride> overrides, Instant at) {
    if (overrides == null || overrides.isEmpty()) {
      return Optional.empty();
    }
    return overrides.stream()
        .filter(override -> override.getDeletedAt() == null)
        .filter(override -> override.getFeeRateBp() != null)
        .filter(
            override ->
                override.getEffectiveFrom() != null && !override.getEffectiveFrom().isAfter(at))
        .filter(
            override -> override.getEffectiveTo() == null || override.getEffectiveTo().isAfter(at))
        .sorted(
            (first, second) -> {
              if (first.getCreatedAt() != null && second.getCreatedAt() != null) {
                return second.getCreatedAt().compareTo(first.getCreatedAt());
              }
              return 0;
            })
        .findFirst();
  }
}
