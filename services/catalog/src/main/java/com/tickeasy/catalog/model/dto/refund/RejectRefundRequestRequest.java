package com.tickeasy.catalog.model.dto.refund;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Admin rejection of a refund request; the reason is shown to the organizer verbatim. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RejectRefundRequestRequest {

  @NotBlank(message = "CATALOG_REFUND_REQUEST_REJECTION_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_REFUND_REQUEST_REJECTION_REASON_REQUIRED")
  private String reason;
}
