package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Vietnamese and English variants of one organizer-written text. Organizers write in one language
 * and may add the other later, so only one variant is required; readers fall back to the variant
 * that exists.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class LocalizedTextRequest {
  private String vi;

  private String en;

  @JsonIgnore
  @AssertTrue(message = "CATALOG_LOCALIZED_TEXT_REQUIRED")
  public boolean isAnyVariantPresent() {
    return hasText(vi) || hasText(en);
  }

  private static boolean hasText(String value) {
    return value != null && !value.isBlank();
  }
}
