package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Category.LocalizedString;
import com.tickeasy.catalog.model.entity.Event;
import java.util.UUID;

/** Minimal organization directory entry; does not grant event-detail access. */
public record EventSummaryResponse(
    UUID id, String slug, LocalizedString name, String bannerUrl, Event.Status status) {
  /** Projects only fields visible to every active organization member. */
  public static EventSummaryResponse from(Event event) {
    return new EventSummaryResponse(
        event.getId(), event.getSlug(), event.getName(), event.getBannerUrl(), event.getStatus());
  }
}
