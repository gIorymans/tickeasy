package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for updating platform operational system parameters. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateSystemParametersRequest {

  @NotNull(message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Min(value = 60, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Max(value = 3600, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  private Integer reservationTtlSeconds;

  @NotNull(message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Min(value = 1, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Max(value = 50, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  private Integer maxTicketsPerOrderDefault;

  @NotNull(message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Min(value = 100, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Max(value = 1000000, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  private Integer waitingRoomThreshold;

  @NotNull(message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Min(value = 15, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Max(value = 1440, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  private Integer checkinWindowBeforeMinutes;

  @NotNull(message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Min(value = 0, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  @Max(value = 1440, message = "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE")
  private Integer checkinWindowAfterMinutes;
}
