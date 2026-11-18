package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for updating platform default commission and payment gateway fee rates. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateDefaultFeeRateRequest {

  @NotNull(message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  @Min(value = 0, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  @Max(value = 10000, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  private Integer defaultFeeRateBp;

  @Min(value = 0, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  @Max(value = 10000, message = "CATALOG_FEE_RATE_OUT_OF_RANGE")
  private Integer gatewayPaymentFeeRateBp;
}
