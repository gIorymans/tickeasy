package com.tickeasy.catalog.model.dto.category;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Vietnamese and English category names; both are required and replaced together. */
@Data
public class CategoryNameRequest {
  @NotBlank(message = "CATALOG_CATEGORY_NAME_VI_REQUIRED")
  @Size(max = 100, message = "CATALOG_CATEGORY_NAME_TOO_LONG")
  private String vi;

  @NotBlank(message = "CATALOG_CATEGORY_NAME_EN_REQUIRED")
  @Size(max = 100, message = "CATALOG_CATEGORY_NAME_TOO_LONG")
  private String en;
}
