package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Request representation of one seat-map zone. */
@Data
public class ZoneRequest {
  @NotBlank(message = "CATALOG_ZONE_ID_REQUIRED")
  @Pattern(regexp = "^[A-Za-z0-9_-]{1,64}$", message = "CATALOG_ZONE_ID_INVALID")
  private String id;

  @NotBlank(message = "CATALOG_ZONE_NAME_REQUIRED")
  @Size(max = 255, message = "CATALOG_ZONE_NAME_TOO_LONG")
  private String name;

  @NotBlank(message = "CATALOG_ZONE_COLOR_REQUIRED")
  @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "CATALOG_ZONE_COLOR_INVALID")
  private String color;

  @NotBlank(message = "CATALOG_ZONE_TYPE_REQUIRED")
  @Pattern(regexp = "^(SEATED|GA)$", message = "CATALOG_ZONE_TYPE_INVALID")
  private String type;

  /** Allowed only for GA zones; the rule depends on {@code type}, so the service checks it. */
  private Integer capacity;
}
