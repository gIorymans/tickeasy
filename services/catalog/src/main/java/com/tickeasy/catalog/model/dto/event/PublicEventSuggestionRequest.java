package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Query for public event name suggestions. */
@Data
public class PublicEventSuggestionRequest {
  @NotBlank(message = "CATALOG_EVENT_SEARCH_KEYWORD_INVALID")
  @Size(min = 2, max = 100, message = "CATALOG_EVENT_SEARCH_KEYWORD_INVALID")
  private String q;

  @Min(value = 1, message = "CATALOG_EVENT_SEARCH_LIMIT_INVALID")
  @Max(value = 10, message = "CATALOG_EVENT_SEARCH_LIMIT_INVALID")
  private int limit = 5;
}
