package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Names a new unlocked copy within the source map's event. */
@Data
public class DuplicateSeatMapRequest {
  @NotBlank(message = "CATALOG_SEAT_MAP_NAME_REQUIRED")
  @Size(max = 255, message = "CATALOG_SEAT_MAP_NAME_TOO_LONG")
  private String name;
}
