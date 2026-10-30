package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;

/** Public list entry; contains no organization, financial or inventory data. */
public record PublicEventSummaryResponse(
    String id,
    String slug,
    LocalizedText name,
    Category category,
    Venue venue,
    String bannerUrl,
    EventStatus status,
    boolean salePaused,
    boolean featured,
    Long minPrice,
    Long maxPrice,
    String currency,
    Instant nextSessionStartsAt,
    int upcomingSessionCount) {

  /** Category reference; slug is the value accepted by the {@code category} filter. */
  public record Category(String id, String slug, LocalizedText name) {}

  /** Venue summary for list rows. */
  public record Venue(LocalizedText name, City city) {}

  /** City reference; code is the value accepted by the {@code city} filter. */
  public record City(String code, LocalizedText name) {}
}
