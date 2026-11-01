package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Organization ledger entry; does not grant event-detail access. */
public record EventSummaryResponse(
    UUID id,
    String slug,
    LocalizedText name,
    String bannerUrl,
    EventStatus status,
    boolean salePaused,
    String categoryId,
    Venue venue,
    List<Session> sessions) {

  /** Where the event is held, without its address or capacity. */
  public record Venue(LocalizedText name, EventResponse.City city) {}

  /** Schedule entry of an undeleted session. */
  public record Session(String id, Instant startsAt, EventSessionStatus status) {}
}
