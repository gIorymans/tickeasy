package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Optional review note when an administrator approves an event change request. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApproveChangeRequest {

  @Size(max = 1000)
  private String reviewNote;
}
