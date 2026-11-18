package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for updating an existing fee rate override. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateFeeRateOverrideRequest {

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
