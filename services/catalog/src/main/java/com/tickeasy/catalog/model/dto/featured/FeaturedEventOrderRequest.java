package com.tickeasy.catalog.model.dto.featured;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.HashSet;
import java.util.List;
import lombok.Data;

/** Every featured event ID in the new display order. */
@Data
public class FeaturedEventOrderRequest {
  @NotEmpty(message = "CATALOG_FEATURED_EVENT_ORDER_REQUIRED")
  private List<
          @NotNull(message = "CATALOG_FEATURED_EVENT_ORDER_ID_REQUIRED")
          @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID") String>
      eventIds;

  /** Each event appears once; UUIDs are compared case-insensitively. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_FEATURED_EVENT_ORDER_DUPLICATED")
  public boolean isWithoutDuplicates() {
    if (eventIds == null) {
      return true;
    }
    HashSet<String> seen = new HashSet<>();
    for (String id : eventIds) {
      if (id != null && !seen.add(id.toLowerCase())) {
        return false;
      }
    }
    return true;
  }
}
