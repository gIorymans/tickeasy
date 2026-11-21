package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Mandatory rejection reason supplied by the administrator when rejecting an event submission. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RejectSubmissionRequest {

  @NotBlank(message = "CATALOG_REJECTION_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_REJECTION_REASON_REQUIRED")
  private String reason;
}
