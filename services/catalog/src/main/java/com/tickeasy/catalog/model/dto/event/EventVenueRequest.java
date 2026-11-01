package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Place where an event is held. */
@Data
public class EventVenueRequest {
  @NotNull(message = "CATALOG_VENUE_NAME_REQUIRED")
  @Valid
  private LocalizedTextRequest name;

  @NotNull(message = "CATALOG_VENUE_CITY_REQUIRED")
  @Valid
  private EventCityRequest city;

  @NotNull(message = "CATALOG_VENUE_ADDRESS_REQUIRED")
  @Valid
  private LocalizedTextRequest address;

  @NotNull(message = "CATALOG_VENUE_LOCATION_REQUIRED")
  @Valid
  private GeoPointRequest location;

  @NotNull(message = "CATALOG_VENUE_CAPACITY_REQUIRED")
  @Min(value = 1, message = "CATALOG_VENUE_CAPACITY_INVALID")
  private Integer maxCapacity;
}
