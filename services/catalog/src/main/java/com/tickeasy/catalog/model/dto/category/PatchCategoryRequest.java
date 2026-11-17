package com.tickeasy.catalog.model.dto.category;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/**
 * Partial update of a category. Absent or {@code null} fields keep their value; {@code name}
 * replaces both languages. The slug never follows a name change by itself. The display order is
 * changed only through the order API.
 */
@Data
public class PatchCategoryRequest {
  @Valid private CategoryNameRequest name;

  @Pattern(regexp = CategorySlugs.PATTERN, message = "CATALOG_CATEGORY_SLUG_INVALID")
  private String slug;

  private Boolean active;

  /** An empty patch is a client mistake, not a no-op. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_CATEGORY_PATCH_EMPTY")
  public boolean isAnyFieldPresent() {
    return name != null || slug != null || active != null;
  }
}
