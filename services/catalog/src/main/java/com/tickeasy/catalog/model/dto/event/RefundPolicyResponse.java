package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.RefundPolicyType;
import java.util.List;

/**
 * Buyer cancellation refund policy. {@code version} is assigned on approval and is null in a draft;
 * {@code maxRefundRateBp} is the current platform ceiling, null when finance config is absent.
 */
public record RefundPolicyResponse(
    RefundPolicyType type,
    String version,
    String configVersion,
    LocalizedText description,
    List<Tier> tiers,
    Integer maxRefundRateBp) {
  /** One time based refund step. */
  public record Tier(Integer minHoursBeforeSession, Integer refundRateBp) {}
}
