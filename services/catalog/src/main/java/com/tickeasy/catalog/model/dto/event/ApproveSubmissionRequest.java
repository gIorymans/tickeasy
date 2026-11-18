package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Optional review note supplied by the administrator when approving an event submission. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApproveSubmissionRequest {

  @Size(max = 1000, message = "CATALOG_REJECTION_REASON_REQUIRED")
  private String reviewNote;
}
