package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** City of a venue. */
@Data
public class EventCityRequest {
  @NotBlank(message = "CATALOG_VENUE_CITY_CODE_REQUIRED")
  private String code;

  @NotNull(message = "CATALOG_VENUE_CITY_NAME_REQUIRED")
  @Valid
  private LocalizedTextRequest name;
}
