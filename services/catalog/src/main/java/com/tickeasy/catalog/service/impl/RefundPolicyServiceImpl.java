package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.RefundPolicyService;
import com.tickeasy.common.exception.ErrorCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Refund policy is one embedded object; changing it is an important change after approval. */
@Service
@RequiredArgsConstructor
public class RefundPolicyServiceImpl implements RefundPolicyService {
  private static final ErrorCode INVALID = ErrorCode.CATALOG_REFUND_POLICY_INPUT_INVALID;
  private static final String FINANCE_KEY = "FINANCE_DEFAULTS";
  private static final Set<String> FIELDS = Set.of("type", "description", "tiers");
  private static final Set<String> TIER_FIELDS = Set.of("minHoursBeforeSession", "refundRateBp");
  private static final int MAX_TIERS = 20;
  private static final int MAX_DESCRIPTION_LENGTH = 2000;
  private final EventServiceSupport support;
  private final PlatformConfigRepository configs;

  /** Returns the saved policy with the current platform ceiling when it is configured. */
  @Override
  public RefundPolicyResponse get(String org, String eventId) {
    Event event = support.authorized(org, eventId, false);
    PlatformConfig config = configs.findByKey(FINANCE_KEY).orElse(null);
    return RefundPolicyResponse.from(
        event.getRefundPolicy(),
        config == null ? null : config.getRefundPolicyConfigVersion(),
        config == null ? null : config.getBuyerCancellationMaxRefundRateBp());
  }

  /** Replaces the policy of a never-approved event after validating it against the ceiling. */
  @Override
  public RefundPolicyResponse put(String org, String eventId, JsonNode body) {
    Event event = support.authorized(org, eventId, true);
    support.requireNeverApproved(event);
    JsonInput.object(body, FIELDS, INVALID);
    if (!body.has("type") || !body.has("description")) throw new EventException(INVALID);
    PlatformConfig config = finance();
    int ceiling = config.getBuyerCancellationMaxRefundRateBp();
    Event.RefundPolicyType type = type(body.get("type"));
    List<Event.RefundTier> tiers = tiers(body.get("tiers"), type, ceiling);
    Event.RefundPolicy policy =
        Event.RefundPolicy.builder()
            .type(type)
            // The immutable version is assigned when the event is approved.
            .version(null)
            .configVersion(config.getRefundPolicyConfigVersion())
            .description(
                JsonInput.localized(body.get("description"), MAX_DESCRIPTION_LENGTH, INVALID))
            .tiers(tiers)
            .build();
    support.update(org, event, new Update().set("refundPolicy", policy));
    return RefundPolicyResponse.from(policy, config.getRefundPolicyConfigVersion(), ceiling);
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

  private Event.RefundPolicyType type(JsonNode node) {
    if (node == null || !node.isTextual()) throw new EventException(INVALID);
    try {
      return Event.RefundPolicyType.valueOf(node.textValue());
    } catch (IllegalArgumentException exception) {
      throw new EventException(INVALID);
    }
  }

  /** Tiers are stored from the farthest to the nearest session so rates never increase. */
  private List<Event.RefundTier> tiers(JsonNode node, Event.RefundPolicyType type, int ceiling) {
    if (node == null || (node.isArray() && node.isEmpty())) {
      if (type == Event.RefundPolicyType.TIERED) throw new EventException(INVALID);
      return List.of();
    }
    if (type == Event.RefundPolicyType.NON_REFUNDABLE || !node.isArray() || node.size() > MAX_TIERS)
      throw new EventException(INVALID);
    List<Event.RefundTier> result = new ArrayList<>();
    Set<Integer> hours = new HashSet<>();
    for (JsonNode item : node) {
      JsonInput.exact(item, TIER_FIELDS, INVALID);
      int before =
          (int) JsonInput.integer(item.get("minHoursBeforeSession"), 0, Integer.MAX_VALUE, INVALID);
      int rate = (int) JsonInput.integer(item.get("refundRateBp"), 0, ceiling, INVALID);
      if (!hours.add(before)) throw new EventException(INVALID);
      result.add(new Event.RefundTier(before, rate));
    }
    result.sort(Comparator.comparing(Event.RefundTier::getMinHoursBeforeSession).reversed());
    for (int i = 1; i < result.size(); i++) {
      if (result.get(i).getRefundRateBp() > result.get(i - 1).getRefundRateBp())
        throw new EventException(INVALID);
    }
    return result;
  }
}
