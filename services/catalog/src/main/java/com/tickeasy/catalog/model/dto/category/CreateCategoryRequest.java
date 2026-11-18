package com.tickeasy.catalog.model.dto.category;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/**
 * New category. A missing slug is generated from the Vietnamese name; a missing {@code active}
 * creates an active category. The category is appended after the last one.
 */
@Data
public class CreateCategoryRequest {
  @NotNull(message = "CATALOG_CATEGORY_NAME_REQUIRED")
  @Valid
  private CategoryNameRequest name;

  @Pattern(regexp = CategorySlugs.PATTERN, message = "CATALOG_CATEGORY_SLUG_INVALID")
  private String slug;

  private Boolean active;
}
