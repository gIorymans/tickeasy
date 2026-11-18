package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.FeeRateOverride;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for creating an organization or event fee rate override. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateFeeRateOverrideRequest {

  @NotNull private FeeRateOverride.Scope scope;

  @NotNull private UUID targetId;

  @NotNull(message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  @Min(value = 0, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  @Max(value = 10000, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  private Integer feeRateBp;

  @NotBlank(message = "CATALOG_MODERATION_REASON_REQUIRED")
  @Size(max = 500, message = "CATALOG_MODERATION_REASON_REQUIRED")
  private String reason;

  private Instant effectiveFrom;

  private Instant effectiveTo;
}
