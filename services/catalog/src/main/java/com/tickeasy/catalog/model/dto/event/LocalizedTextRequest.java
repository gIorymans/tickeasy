package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Vietnamese and English variants of one text; both are required. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class LocalizedTextRequest {
  @NotBlank(message = "CATALOG_LOCALIZED_VI_REQUIRED")
  private String vi;

  @NotBlank(message = "CATALOG_LOCALIZED_EN_REQUIRED")
  private String en;
}
