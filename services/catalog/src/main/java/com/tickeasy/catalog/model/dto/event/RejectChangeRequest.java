package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Request payload for an administrator rejecting an event change request. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RejectChangeRequest {

  @NotBlank(message = "CATALOG_REJECTION_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_REJECTION_REASON_REQUIRED")
  private String reason;
}
