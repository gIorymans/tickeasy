package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;

/** The complete list of general admission zones an event defines for itself. */
@Data
public class ReplaceCustomZonesRequest {
  @NotNull(message = "CATALOG_ZONE_REQUIRED")
  private List<@NotNull(message = "CATALOG_ZONE_REQUIRED") @Valid Zone> zones;

  /** One general admission zone; its color is a hex value or a design-system color token. */
  @Data
  public static class Zone {
    @NotBlank(message = "CATALOG_ZONE_ID_REQUIRED")
    @Pattern(regexp = "^[A-Za-z0-9_-]{1,64}$", message = "CATALOG_ZONE_ID_INVALID")
    private String id;

    @NotBlank(message = "CATALOG_ZONE_NAME_REQUIRED")
    @Size(max = 255, message = "CATALOG_ZONE_NAME_TOO_LONG")
    private String name;

    @NotBlank(message = "CATALOG_ZONE_COLOR_REQUIRED")
    @Pattern(
        regexp = "^(#[0-9a-fA-F]{6}|var\\(--[a-z0-9-]{1,64}\\))$",
        message = "CATALOG_ZONE_COLOR_INVALID")
    private String color;

    @NotNull(message = "CATALOG_ZONE_CAPACITY_INVALID")
    @Min(value = 1, message = "CATALOG_ZONE_CAPACITY_INVALID")
    private Integer capacity;
  }
}
