package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.dto.PageRequest;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Validated camelCase query of the public event directory. */
@Data
@EqualsAndHashCode(callSuper = true)
public class PublicEventQuery extends PageRequest {
  @Size(max = 100, message = "CATALOG_EVENT_SEARCH_KEYWORD_INVALID")
  private String q;

  @Pattern(
      regexp = "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$",
      message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private String city;

  @Pattern(
      regexp = "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$",
      message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private String category;

  private Boolean featured;
  private Boolean upcoming;
  private Instant startsFrom;
  private Instant startsTo;

  @Min(value = 0, message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private Long priceMin;

  @Min(value = 0, message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private Long priceMax;

  private String sort;
}
