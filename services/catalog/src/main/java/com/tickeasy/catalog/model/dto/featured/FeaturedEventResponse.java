package com.tickeasy.catalog.model.dto.featured;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;

/**
 * A pinned event with what an admin needs to judge whether it should stay pinned.
 *
 * @param nextSessionStartsAt start of the nearest upcoming non-cancelled session, null if none
 * @param displayOrder position on the home page, ascending
 */
public record FeaturedEventResponse(
    String eventId,
    String slug,
    LocalizedText name,
    String bannerUrl,
    Organization organization,
    EventStatus status,
    boolean salePaused,
    Instant saleStartAt,
    Instant saleEndAt,
    Instant nextSessionStartsAt,
    Integer displayOrder,
    Instant featuredAt) {

  /** Owning organization; {@code name} is null when Identity is unavailable or does not know it. */
  public record Organization(String id, String name) {}
}
