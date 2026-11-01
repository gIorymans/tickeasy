package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.Objects;
import lombok.Data;

/** GeoJSON point of a venue: {@code coordinates} is {@code [longitude, latitude]}. */
@Data
public class GeoPointRequest {
  private static final double MAX_LONGITUDE = 180;
  private static final double MAX_LATITUDE = 90;

  @NotNull(message = "CATALOG_VENUE_LOCATION_TYPE_INVALID")
  @Pattern(regexp = "^Point$", message = "CATALOG_VENUE_LOCATION_TYPE_INVALID")
  private String type;

  @NotNull(message = "CATALOG_VENUE_COORDINATES_INVALID")
  private List<Double> coordinates;

  /** Absent coordinates are reported by {@code @NotNull}; this checks the shape and ranges. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_VENUE_COORDINATES_INVALID")
  public boolean isCoordinatesInRange() {
    if (coordinates == null) {
      return true;
    }
    if (coordinates.size() != 2 || coordinates.stream().anyMatch(Objects::isNull)) {
      return false;
    }
    return Math.abs(coordinates.get(0)) <= MAX_LONGITUDE
        && Math.abs(coordinates.get(1)) <= MAX_LATITUDE;
  }
}
