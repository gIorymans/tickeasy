package com.tickeasy.catalog.model.dto.seatmap;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;

/** Request payload for creating an organization-owned seat-map template. */
@Data
public class CreateSeatMapRequest {
  /** Optional: a template belongs to the organization and may exist before any event. */
  @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
  private String eventId;

  @NotBlank(message = "CATALOG_SEAT_MAP_NAME_REQUIRED")
  @Size(max = 255, message = "CATALOG_SEAT_MAP_NAME_TOO_LONG")
  private String name;

  @NotEmpty(message = "CATALOG_ZONES_REQUIRED")
  @Valid
  private List<@NotNull(message = "CATALOG_ZONE_REQUIRED") ZoneRequest> zones;

  @Valid private List<@NotNull(message = "CATALOG_SEAT_REQUIRED") SeatRequest> seats;
}
