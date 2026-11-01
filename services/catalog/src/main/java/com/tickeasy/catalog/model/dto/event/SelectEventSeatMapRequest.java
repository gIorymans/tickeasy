package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Chooses the organization's seat-map template to snapshot into every session. */
@Data
public class SelectEventSeatMapRequest {
  @NotBlank(message = "CATALOG_SEAT_MAP_ID_REQUIRED")
  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SEAT_MAP_ID_INVALID")
  private String seatMapId;
}
