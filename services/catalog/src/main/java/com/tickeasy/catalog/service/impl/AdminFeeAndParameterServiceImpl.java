package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideListQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideResponse;
import com.tickeasy.catalog.model.dto.event.SystemParametersResponse;
import com.tickeasy.catalog.model.dto.event.UpdateDefaultFeeRateRequest;
import com.tickeasy.catalog.model.dto.event.UpdateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.UpdateSystemParametersRequest;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.FeeRateOverrideRepository;
import com.tickeasy.catalog.repository.PlatformConfigChangeRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.AdminFeeAndParameterService;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminFeeAndParameterServiceImpl implements AdminFeeAndParameterService {

  private static final String FINANCE_DEFAULTS_KEY = "FINANCE_DEFAULTS";
  private static final String OPERATIONS_GROUP = "operations";
  private static final String FEE_RATE_GROUP = "FEE_RATE";
  private static final String DEFAULT_FEE_RATE_KEY = "defaultFeeRateBp";
  private static final String GATEWAY_PAYMENT_FEE_RATE_KEY = "gatewayPaymentFeeRateBp";
  private static final String OVERRIDE_FEE_RATE_KEY = "feeRateBp";

  private static final int MIN_FEE_RATE_BP = 0;
  private static final int MAX_FEE_RATE_BP = 10_000;
  private static final int MAX_REASON_LENGTH = 500;
  private static final int DEFAULT_PAGE_SIZE = 20;

  private static final int MIN_RESERVATION_TTL_SECONDS = 60;
  private static final int MAX_RESERVATION_TTL_SECONDS = 3_600;

  private static final int MIN_MAX_TICKETS_PER_ORDER = 1;
  private static final int MAX_MAX_TICKETS_PER_ORDER = 50;

  private static final int MIN_WAITING_ROOM_THRESHOLD = 100;
  private static final int MAX_WAITING_ROOM_THRESHOLD = 1_000_000;

  private static final int MIN_CHECKIN_WINDOW_BEFORE_MINUTES = 15;
  private static final int MAX_CHECKIN_WINDOW_BEFORE_MINUTES = 1_440;

  private static final int MIN_CHECKIN_WINDOW_AFTER_MINUTES = 0;
  private static final int MAX_CHECKIN_WINDOW_AFTER_MINUTES = 1_440;

  private final PlatformConfigRepository platformConfigRepository;
  private final FeeRateOverrideRepository feeRateOverrideRepository;
  private final EventRepository eventRepository;
  private final AdminSystemParameterService adminSystemParameterService;
  private final PlatformConfigChangeRepository platformConfigChangeRepository;

  @Override
  public DefaultFeeRateResponse getDefaultFeeRate() {
    PlatformConfig config =
        platformConfigRepository
            .findByKey(FINANCE_DEFAULTS_KEY)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE));
    if (config.getDefaultFeeRateBp() == null) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }
    return DefaultFeeRateResponse.fromEntity(config);
  }

  @Override
  @Transactional("catalogTransactionManager")
  public DefaultFeeRateResponse updateDefaultFeeRate(
      UUID adminId, UpdateDefaultFeeRateRequest request) {
    if (request == null) {
      throw new EventException(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);
    }
    validateFeeRateBp(request.getDefaultFeeRateBp());
    if (request.getGatewayPaymentFeeRateBp() != null) {
      validateFeeRateBp(request.getGatewayPaymentFeeRateBp());
    }

    PlatformConfig config =
        platformConfigRepository
            .findByKey(FINANCE_DEFAULTS_KEY)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE));

    Instant occurredAt = Instant.now();
    List<PlatformConfigChange> changes = new ArrayList<>();

    Integer previousDefaultFeeRateBp = config.getDefaultFeeRateBp();
    config.setDefaultFeeRateBp(request.getDefaultFeeRateBp());
    if (!Objects.equals(previousDefaultFeeRateBp, request.getDefaultFeeRateBp())) {
      changes.add(
          buildFeeRateChange(
              adminId,
              PlatformConfigChange.Scope.PLATFORM,
              null,
              DEFAULT_FEE_RATE_KEY,
              previousDefaultFeeRateBp,
              request.getDefaultFeeRateBp(),
              null,
              occurredAt));
    }

    if (request.getGatewayPaymentFeeRateBp() != null) {
      Integer previousGatewayPaymentFeeRateBp = config.getGatewayPaymentFeeRateBp();
      config.setGatewayPaymentFeeRateBp(request.getGatewayPaymentFeeRateBp());
      if (!Objects.equals(previousGatewayPaymentFeeRateBp, request.getGatewayPaymentFeeRateBp())) {
        changes.add(
            buildFeeRateChange(
                adminId,
                PlatformConfigChange.Scope.PLATFORM,
                null,
                GATEWAY_PAYMENT_FEE_RATE_KEY,
                previousGatewayPaymentFeeRateBp,
                request.getGatewayPaymentFeeRateBp(),
                null,
                occurredAt));
      }
    }

    config.setUpdatedByUserId(adminId);
    config.setUpdatedAt(occurredAt);

    PlatformConfig saved = platformConfigRepository.save(config);
    platformConfigChangeRepository.saveAll(changes);
    return DefaultFeeRateResponse.fromEntity(saved);
  }

  @Override
  public PageResponse<FeeRateOverrideResponse> listOverrides(FeeRateOverrideListQuery query) {
    int page = query != null ? Math.max(0, query.getPage()) : 0;
    int size = (query != null && query.getSize() >= 1) ? query.getSize() : DEFAULT_PAGE_SIZE;
    Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));

    FeeRateOverride.Scope scope = query != null ? query.getScope() : null;
    UUID targetId = query != null ? query.getTargetId() : null;

    Page<FeeRateOverride> overridePage;
    if (scope != null && targetId != null) {
      overridePage =
          feeRateOverrideRepository.findByScopeAndTargetIdAndDeletedAtIsNull(
              scope, targetId, pageable);
    } else if (scope != null) {
      overridePage = feeRateOverrideRepository.findByScopeAndDeletedAtIsNull(scope, pageable);
    } else if (targetId != null) {
      overridePage = feeRateOverrideRepository.findByTargetIdAndDeletedAtIsNull(targetId, pageable);
    } else {
      overridePage = feeRateOverrideRepository.findByDeletedAtIsNull(pageable);
    }

    List<FeeRateOverrideResponse> content =
        overridePage.getContent().stream().map(FeeRateOverrideResponse::fromEntity).toList();

    return PageResponse.of(content, page, size, overridePage.getTotalElements());
  }

  @Override
  @Transactional("catalogTransactionManager")
  public FeeRateOverrideResponse createOverride(
      UUID adminId, CreateFeeRateOverrideRequest request) {
    if (request == null || request.getScope() == null || request.getTargetId() == null) {
      throw new EventException(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);
    }
    validateFeeRateBp(request.getFeeRateBp());
    String reason = validateReason(request.getReason());

    Instant now = Instant.now();
    Instant effectiveFrom = request.getEffectiveFrom() != null ? request.getEffectiveFrom() : now;
    validateEffectiveDateRange(effectiveFrom, request.getEffectiveTo());

    if (request.getScope() == FeeRateOverride.Scope.EVENT) {
      ensureEventFeeUnlocked(request.getTargetId());
    }

    if (feeRateOverrideRepository.existsByScopeAndTargetIdAndDeletedAtIsNull(
        request.getScope(), request.getTargetId())) {
      throw new EventException(ErrorCode.CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE);
    }

    FeeRateOverride override =
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(request.getScope())
            .targetId(request.getTargetId())
            .feeRateBp(request.getFeeRateBp())
            .reason(reason)
            .effectiveFrom(effectiveFrom)
            .effectiveTo(request.getEffectiveTo())
            .createdBy(adminId)
            .updatedBy(adminId)
            .createdAt(now)
            .updatedAt(now)
            .build();

    FeeRateOverride saved = feeRateOverrideRepository.save(override);
    platformConfigChangeRepository.save(
        buildFeeRateChange(
            adminId,
            toHistoryScope(request.getScope()),
            request.getTargetId(),
            OVERRIDE_FEE_RATE_KEY,
            null,
            saved.getFeeRateBp(),
            reason,
            now));
    return FeeRateOverrideResponse.fromEntity(saved);
  }

  @Override
  @Transactional("catalogTransactionManager")
  public FeeRateOverrideResponse updateOverride(
      UUID adminId, String overrideId, UpdateFeeRateOverrideRequest request) {
    ObjectId objectId = parseOverrideId(overrideId);
    if (request == null) {
      throw new EventException(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);
    }
    validateFeeRateBp(request.getFeeRateBp());
    String reason = validateReason(request.getReason());

    FeeRateOverride existing =
        feeRateOverrideRepository
            .findByIdAndDeletedAtIsNull(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_FEE_OVERRIDE_NOT_FOUND));

    Instant now = Instant.now();
    Instant effectiveFrom =
        request.getEffectiveFrom() != null
            ? request.getEffectiveFrom()
            : (existing.getEffectiveFrom() != null ? existing.getEffectiveFrom() : now);
    validateEffectiveDateRange(effectiveFrom, request.getEffectiveTo());

    if (existing.getScope() == FeeRateOverride.Scope.EVENT) {
      ensureEventFeeUnlocked(existing.getTargetId());
    }

    Integer previousFeeRateBp = existing.getFeeRateBp();
    existing.setFeeRateBp(request.getFeeRateBp());
    existing.setReason(reason);
    existing.setEffectiveFrom(effectiveFrom);
    existing.setEffectiveTo(request.getEffectiveTo());
    existing.setUpdatedBy(adminId);
    existing.setUpdatedAt(now);

    FeeRateOverride saved = feeRateOverrideRepository.save(existing);
    if (!Objects.equals(previousFeeRateBp, saved.getFeeRateBp())) {
      platformConfigChangeRepository.save(
          buildFeeRateChange(
              adminId,
              toHistoryScope(saved.getScope()),
              saved.getTargetId(),
              OVERRIDE_FEE_RATE_KEY,
              previousFeeRateBp,
              saved.getFeeRateBp(),
              reason,
              now));
    }
    return FeeRateOverrideResponse.fromEntity(saved);
  }

  @Override
  @Transactional("catalogTransactionManager")
  public void deleteOverride(UUID adminId, String overrideId) {
    ObjectId objectId = parseOverrideId(overrideId);
    FeeRateOverride existing =
        feeRateOverrideRepository
            .findByIdAndDeletedAtIsNull(objectId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_FEE_OVERRIDE_NOT_FOUND));

    if (existing.getScope() == FeeRateOverride.Scope.EVENT) {
      ensureEventFeeUnlocked(existing.getTargetId());
    }

    Instant now = Instant.now();
    existing.setDeletedAt(now);
    existing.setUpdatedBy(adminId);
    existing.setUpdatedAt(now);

    FeeRateOverride saved = feeRateOverrideRepository.save(existing);
    platformConfigChangeRepository.save(
        buildFeeRateChange(
            adminId,
            toHistoryScope(saved.getScope()),
            saved.getTargetId(),
            OVERRIDE_FEE_RATE_KEY,
            saved.getFeeRateBp(),
            null,
            null,
            now));
  }

  @Override
  public PageResponse<FeeRateChangeResponse> listFeeRateHistory(FeeRateChangeQuery query) {
    int page = query != null ? Math.max(0, query.getPage()) : 0;
    int size = (query != null && query.getSize() >= 1) ? query.getSize() : DEFAULT_PAGE_SIZE;
    Pageable pageable =
        PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by("id")));

    PlatformConfigChange.Scope scope = query != null ? query.getScope() : null;
    UUID targetId = query != null ? query.getTargetId() : null;

    Page<PlatformConfigChange> history;
    if (scope != null && targetId != null) {
      history =
          platformConfigChangeRepository.findByGroupAndScopeAndTargetId(
              FEE_RATE_GROUP, scope, targetId, pageable);
    } else if (scope != null) {
      history = platformConfigChangeRepository.findByGroupAndScope(FEE_RATE_GROUP, scope, pageable);
    } else if (targetId != null) {
      history =
          platformConfigChangeRepository.findByGroupAndTargetId(FEE_RATE_GROUP, targetId, pageable);
    } else {
      history = platformConfigChangeRepository.findByGroup(FEE_RATE_GROUP, pageable);
    }

    List<FeeRateChangeResponse> content =
        history.getContent().stream().map(FeeRateChangeResponse::fromEntity).toList();
    return PageResponse.of(content, page, size, history.getTotalElements());
  }

  @Override
  public SystemParametersResponse getSystemParameters() {
    return toSystemParametersResponse(adminSystemParameterService.getGroup(OPERATIONS_GROUP));
  }

  @Override
  @Transactional
  public SystemParametersResponse updateSystemParameters(
      UUID adminId, UpdateSystemParametersRequest request) {
    validateSystemParameters(request);

    Map<String, Integer> values = new LinkedHashMap<>();
    values.put("reservationTtlSeconds", request.getReservationTtlSeconds());
    values.put("maxTicketsPerOrderDefault", request.getMaxTicketsPerOrderDefault());
    values.put("waitingRoomThreshold", request.getWaitingRoomThreshold());
    values.put("checkinWindowBeforeMinutes", request.getCheckinWindowBeforeMinutes());
    values.put("checkinWindowAfterMinutes", request.getCheckinWindowAfterMinutes());

    SystemParameterGroupResponse updated =
        adminSystemParameterService.updateGroup(
            adminId, OPERATIONS_GROUP, new UpdateSystemParameterValuesRequest(values));
    return toSystemParametersResponse(updated);
  }

  private PlatformConfigChange.Scope toHistoryScope(FeeRateOverride.Scope scope) {
    return PlatformConfigChange.Scope.valueOf(scope.name());
  }

  private PlatformConfigChange buildFeeRateChange(
      UUID adminId,
      PlatformConfigChange.Scope scope,
      UUID targetId,
      String key,
      Integer previousValue,
      Integer newValue,
      String note,
      Instant occurredAt) {
    return PlatformConfigChange.builder()
        .id(new ObjectId())
        .group(FEE_RATE_GROUP)
        .scope(scope)
        .targetId(targetId)
        .key(key)
        .previousValue(previousValue)
        .newValue(newValue)
        .note(note)
        .actorAccountId(adminId)
        .actorName(null)
        .occurredAt(occurredAt)
        .build();
  }

  private void ensureEventFeeUnlocked(UUID eventId) {
    Event event =
        eventRepository
            .findByIdAndDeletedAtIsNull(eventId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
    if (event.getFeeLockedAt() != null || event.getFirstApprovedAt() != null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_FEE_ALREADY_LOCKED);
    }
  }

  private void validateFeeRateBp(Integer feeRateBp) {
    if (feeRateBp == null || feeRateBp < MIN_FEE_RATE_BP || feeRateBp > MAX_FEE_RATE_BP) {
      throw new EventException(ErrorCode.CATALOG_FEE_RATE_OUT_OF_RANGE);
    }
  }

  private String validateReason(String rawReason) {
    if (rawReason == null
        || rawReason.trim().isEmpty()
        || rawReason.trim().length() > MAX_REASON_LENGTH) {
      throw new EventException(ErrorCode.CATALOG_MODERATION_REASON_REQUIRED);
    }
    return rawReason.trim();
  }

  private void validateEffectiveDateRange(Instant effectiveFrom, Instant effectiveTo) {
    if (effectiveTo != null && !effectiveTo.isAfter(effectiveFrom)) {
      throw new EventException(ErrorCode.CATALOG_INVALID_EFFECTIVE_DATE_RANGE);
    }
  }

  private ObjectId parseOverrideId(String overrideId) {
    if (overrideId == null || !ObjectId.isValid(overrideId)) {
      throw new EventException(ErrorCode.CATALOG_FEE_OVERRIDE_ID_INVALID);
    }
    return new ObjectId(overrideId);
  }

  private void validateSystemParameters(UpdateSystemParametersRequest request) {
    if (request == null) {
      throw new EventException(ErrorCode.CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE);
    }
    validateRange(
        request.getReservationTtlSeconds(),
        MIN_RESERVATION_TTL_SECONDS,
        MAX_RESERVATION_TTL_SECONDS);
    validateRange(
        request.getMaxTicketsPerOrderDefault(),
        MIN_MAX_TICKETS_PER_ORDER,
        MAX_MAX_TICKETS_PER_ORDER);
    validateRange(
        request.getWaitingRoomThreshold(), MIN_WAITING_ROOM_THRESHOLD, MAX_WAITING_ROOM_THRESHOLD);
    validateRange(
        request.getCheckinWindowBeforeMinutes(),
        MIN_CHECKIN_WINDOW_BEFORE_MINUTES,
        MAX_CHECKIN_WINDOW_BEFORE_MINUTES);
    validateRange(
        request.getCheckinWindowAfterMinutes(),
        MIN_CHECKIN_WINDOW_AFTER_MINUTES,
        MAX_CHECKIN_WINDOW_AFTER_MINUTES);
  }

  private void validateRange(Integer value, int min, int max) {
    if (value == null || value < min || value > max) {
      throw new EventException(ErrorCode.CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE);
    }
  }

  private SystemParametersResponse toSystemParametersResponse(SystemParameterGroupResponse group) {
    Map<String, Integer> values = group.values();
    return new SystemParametersResponse(
        values.get("reservationTtlSeconds"),
        values.get("maxTicketsPerOrderDefault"),
        values.get("waitingRoomThreshold"),
        values.get("checkinWindowBeforeMinutes"),
        values.get("checkinWindowAfterMinutes"),
        group.updatedBy() != null ? group.updatedBy().accountId().toString() : null,
        group.updatedAt());
  }
}
