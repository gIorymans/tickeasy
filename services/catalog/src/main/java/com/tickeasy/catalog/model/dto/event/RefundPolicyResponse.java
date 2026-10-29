package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import java.util.List;

/**
 * Buyer cancellation refund policy. {@code version} is assigned on approval and is null in a draft;
 * {@code maxRefundRateBp} is the current platform ceiling, null when finance config is absent.
 */
public record RefundPolicyResponse(
    Event.RefundPolicyType type,
    String version,
    String configVersion,
    Category.LocalizedString description,
    List<Tier> tiers,
    Integer maxRefundRateBp) {
  /** One time based refund step. */
  public record Tier(Integer minHoursBeforeSession, Integer refundRateBp) {}

  /** Converts the stored policy, defaulting to NON_REFUNDABLE when none was configured. */
  public static RefundPolicyResponse from(
      Event.RefundPolicy value, String platformConfigVersion, Integer maxRefundRateBp) {
    if (value == null) {
      return new RefundPolicyResponse(
          Event.RefundPolicyType.NON_REFUNDABLE,
          null,
          platformConfigVersion,
          null,
          List.of(),
          maxRefundRateBp);
    }
    return new RefundPolicyResponse(
        value.getType(),
        value.getVersion(),
        value.getConfigVersion(),
        value.getDescription(),
        value.getTiers() == null
            ? List.of()
            : value.getTiers().stream()
                .map(tier -> new Tier(tier.getMinHoursBeforeSession(), tier.getRefundRateBp()))
                .toList(),
        maxRefundRateBp);
  }
}
