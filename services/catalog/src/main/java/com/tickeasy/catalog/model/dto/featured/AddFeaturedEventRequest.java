package com.tickeasy.catalog.model.dto.featured;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Pins one PUBLISHED event to the end of the featured list. */
@Data
public class AddFeaturedEventRequest {
  @NotBlank(message = "CATALOG_EVENT_ID_REQUIRED")
  @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
  private String eventId;
}
