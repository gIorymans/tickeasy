package com.tickeasy.catalog.model.dto.refund;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Optional body of an admin approval. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApproveRefundRequestRequest {

  @Size(max = 1000, message = "CATALOG_REFUND_REQUEST_NOTE_TOO_LONG")
  private String note;
}
