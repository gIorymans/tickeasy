package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Replaces the buyer cancellation policy of a never-approved event. */
public record UpdateRefundPolicyRequest(
    @NotBlank(message = "CATALOG_REFUND_POLICY_TYPE_REQUIRED")
        @ValidEnum(
            enumClass = RefundPolicyType.class,
            message = "CATALOG_REFUND_POLICY_TYPE_INVALID")
        String type,
    @Valid Description description,
    @Size(max = 20, message = "CATALOG_REFUND_POLICY_TIERS_INVALID")
        List<@NotNull(message = "CATALOG_REFUND_POLICY_TIER_REQUIRED") @Valid Tier> tiers) {

  /** Optional localized explanation; buyers otherwise see the policy built from its tiers. */
  public record Description(
      @Size(max = 2000, message = "CATALOG_REFUND_POLICY_DESCRIPTION_INVALID") String vi,
      @Size(max = 2000, message = "CATALOG_REFUND_POLICY_DESCRIPTION_INVALID") String en) {

    /** One language is enough; buyers of the other language see it as written. */
    @JsonIgnore
    @AssertTrue(message = "CATALOG_REFUND_POLICY_DESCRIPTION_INVALID")
    public boolean isAnyVariantPresent() {
      return (vi != null && !vi.isBlank()) || (en != null && !en.isBlank());
    }
  }

  /** One refund step, expressed in hours before the selected session. */
  public record Tier(
      @NotNull(message = "CATALOG_REFUND_POLICY_HOURS_REQUIRED")
          @Min(value = 0, message = "CATALOG_REFUND_POLICY_HOURS_INVALID")
          Integer minHoursBeforeSession,
      @NotNull(message = "CATALOG_REFUND_POLICY_RATE_REQUIRED")
          @Min(value = 0, message = "CATALOG_REFUND_POLICY_RATE_INVALID")
          Integer refundRateBp) {}

  @JsonIgnore
  @AssertTrue(message = "CATALOG_REFUND_POLICY_TIERS_INVALID")
  public boolean isTierConfigurationValid() {
    if (type == null) {
      return true;
    }
    return switch (type) {
      case "NON_REFUNDABLE" -> tiers == null || tiers.isEmpty();
      case "TIERED" -> tiers != null && !tiers.isEmpty();
      default -> true;
    };
  }
}
