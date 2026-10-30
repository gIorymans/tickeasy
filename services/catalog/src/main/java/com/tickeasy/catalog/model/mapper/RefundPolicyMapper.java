package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.RefundPolicyType;
import java.util.List;
import org.springframework.stereotype.Component;

/** Maps the stored refund policy without exposing persistence model types. */
@Component
public class RefundPolicyMapper {
  public RefundPolicyResponse toResponse(
      Event.RefundPolicy policy, String platformConfigVersion, Integer maxRefundRateBp) {
    if (policy == null) {
      return new RefundPolicyResponse(
          RefundPolicyType.NON_REFUNDABLE,
          null,
          platformConfigVersion,
          null,
          List.of(),
          maxRefundRateBp);
    }
    var description = policy.getDescription();
    return new RefundPolicyResponse(
        policy.getType(),
        policy.getVersion(),
        policy.getConfigVersion(),
        description == null ? null : new LocalizedText(description.getVi(), description.getEn()),
        policy.getTiers() == null
            ? List.of()
            : policy.getTiers().stream()
                .map(
                    tier ->
                        new RefundPolicyResponse.Tier(
                            tier.getMinHoursBeforeSession(), tier.getRefundRateBp()))
                .toList(),
        maxRefundRateBp);
  }
}
