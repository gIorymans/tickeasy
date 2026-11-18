package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for pausing ticket sales of an approved or published event. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SalesPauseRequest {

  @NotBlank(message = "CATALOG_MODERATION_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_MODERATION_REASON_REQUIRED")
  private String reason;
}
