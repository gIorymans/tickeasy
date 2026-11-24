package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateRefundPolicyRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.mapper.RefundPolicyMapper;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.RefundPolicyService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.exception.ErrorCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Refund policy is one embedded object; changing it is an important change after approval. */
@Service
@RequiredArgsConstructor
public class RefundPolicyServiceImpl implements RefundPolicyService {
  private static final String FINANCE_KEY = "FINANCE_DEFAULTS";
  private final EventAccessLoader loader;
  private final EventEditPolicy editPolicy;
  private final GuardedEventWriter writer;
  private final PlatformConfigRepository configs;
  private final RefundPolicyMapper mapper;

  /** Returns the saved policy with the current platform ceiling when it is configured. */
  @Override
  public RefundPolicyResponse get(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    PlatformConfig config = configs.findByKey(FINANCE_KEY).orElse(null);
    return mapper.toResponse(
        event.getRefundPolicy(),
        config == null ? null : config.getRefundPolicyConfigVersion(),
        config == null ? null : config.getBuyerCancellationMaxRefundRateBp());
  }

  /** Replaces the policy of a never-approved event after validating it against the ceiling. */
  @Override
  public RefundPolicyResponse put(
      UUID organizationId, UUID actorId, UUID eventId, UpdateRefundPolicyRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    editPolicy.requireNeverApproved(event);
    PlatformConfig config = finance();
    int ceiling = config.getBuyerCancellationMaxRefundRateBp();
    RefundPolicyType type = RefundPolicyType.valueOf(request.type());
    List<Event.RefundTier> tiers = tiers(request.tiers(), ceiling);
    Event.RefundPolicy policy =
        Event.RefundPolicy.builder()
            .type(type)
            // The immutable version is assigned when the event is approved.
            .version(null)
            .configVersion(config.getRefundPolicyConfigVersion())
            .description(
                request.description() == null
                    ? null
                    : new com.tickeasy.catalog.model.entity.Category.LocalizedString(
                        blankToNull(request.description().vi()),
                        blankToNull(request.description().en())))
            .tiers(tiers)
            .build();
    writer.updateRefundPolicy(event, policy);
    return mapper.toResponse(policy, config.getRefundPolicyConfigVersion(), ceiling);
  }

  private PlatformConfig finance() {
    PlatformConfig config = configs.findByKey(FINANCE_KEY).orElse(null);
    if (config == null
        || config.getBuyerCancellationMaxRefundRateBp() == null
        || config.getRefundPolicyConfigVersion() == null) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }
    return config;
  }

  /** Tiers are stored from the farthest to the nearest session so rates never increase. */
  private List<Event.RefundTier> tiers(List<UpdateRefundPolicyRequest.Tier> input, int ceiling) {
    if (input == null || input.isEmpty()) {
      return List.of();
    }
    List<Event.RefundTier> result = new ArrayList<>();
    Set<Integer> hours = new HashSet<>();
    for (UpdateRefundPolicyRequest.Tier item : input) {
      int before = item.minHoursBeforeSession();
      int rate = item.refundRateBp();
      if (rate > ceiling) {
        throw new EventException(ErrorCode.CATALOG_REFUND_POLICY_RATE_INVALID);
      }
      if (!hours.add(before)) {
        throw new EventException(ErrorCode.CATALOG_REFUND_POLICY_HOURS_DUPLICATED);
      }
      result.add(new Event.RefundTier(before, rate));
    }
    result.sort(Comparator.comparing(Event.RefundTier::getMinHoursBeforeSession).reversed());
    for (int i = 1; i < result.size(); i++) {
      if (result.get(i).getRefundRateBp() > result.get(i - 1).getRefundRateBp()) {
        throw new EventException(ErrorCode.CATALOG_REFUND_POLICY_RATE_ORDER_INVALID);
      }
    }
    return result;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
