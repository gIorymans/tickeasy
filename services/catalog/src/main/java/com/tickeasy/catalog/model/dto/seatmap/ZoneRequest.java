package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Request representation of one seat-map zone. */
@Data
public class ZoneRequest {
  @NotBlank(message = "CATALOG_ZONE_ID_REQUIRED")
  @Size(max = 64, message = "CATALOG_ZONE_ID_INVALID")
  private String id;

  @NotBlank(message = "CATALOG_ZONE_NAME_REQUIRED")
  @Size(max = 255, message = "CATALOG_ZONE_NAME_TOO_LONG")
  private String name;

  @NotBlank(message = "CATALOG_ZONE_COLOR_REQUIRED")
  @Size(max = 7, message = "CATALOG_ZONE_COLOR_INVALID")
  private String color;

  @NotBlank(message = "CATALOG_ZONE_TYPE_REQUIRED")
  private String type;

  private Integer capacity;
}
