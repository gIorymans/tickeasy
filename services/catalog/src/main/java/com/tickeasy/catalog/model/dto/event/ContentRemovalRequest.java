package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request payload for removing violating content fields from an event. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ContentRemovalRequest {

  @NotEmpty(message = "CATALOG_MODERATION_INVALID_TARGET")
  private List<String> targetFields;

  @NotBlank(message = "CATALOG_MODERATION_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_MODERATION_REASON_REQUIRED")
  private String reason;
}
