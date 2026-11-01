package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Pagination envelope matching the REST standard without changing shared responses. */
public record EventListResponse(List<EventSummaryResponse> data, Meta meta) {
  public record Meta(
      long total,
      int page,
      @JsonProperty("page_size") int pageSize,
      @JsonProperty("has_next") boolean hasNext) {}
}
