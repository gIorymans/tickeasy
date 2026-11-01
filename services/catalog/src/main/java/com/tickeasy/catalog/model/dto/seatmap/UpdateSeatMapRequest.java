package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;

/** Full replacement payload for an existing, unlocked seat-map template. */
@Data
public class UpdateSeatMapRequest {
  @NotBlank(message = "CATALOG_SEAT_MAP_NAME_REQUIRED")
  @Size(max = 255, message = "CATALOG_SEAT_MAP_NAME_TOO_LONG")
  private String name;

  @NotEmpty(message = "CATALOG_ZONES_REQUIRED")
  @Valid
  private List<@NotNull(message = "CATALOG_ZONE_REQUIRED") ZoneRequest> zones;

  @Valid private List<@NotNull(message = "CATALOG_SEAT_REQUIRED") SeatRequest> seats;
}
