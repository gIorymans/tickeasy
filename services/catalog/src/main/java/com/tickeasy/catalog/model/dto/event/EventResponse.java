package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Category.LocalizedString;
import com.tickeasy.catalog.model.entity.Event;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Organization content view; excludes locked fees and financial data. */
public record EventResponse(
    String id,
    UUID orgId,
    String categoryId,
    String slug,
    LocalizedString name,
    Event.Venue venue,
    LocalizedString description,
    String bannerUrl,
    LocalizedString rules,
    List<Event.Faq> faqs,
    Event.Status status,
    boolean salePaused,
    Instant saleStartAt,
    Instant saleEndAt,
    UUID createdBy,
    Instant createdAt,
    Instant updatedAt,
    Long revision) {
  /** Converts identifiers explicitly rather than serializing BSON objects. */
  public static EventResponse from(Event event) {
    return new EventResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getCategoryId() == null ? null : event.getCategoryId().toHexString(),
        event.getSlug(),
        event.getName(),
        event.getVenue(),
        event.getDescription(),
        event.getBannerUrl(),
        event.getRules(),
        event.getFaqs() == null ? List.of() : event.getFaqs(),
        event.getStatus(),
        event.isSalePaused(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getCreatedBy(),
        event.getCreatedAt(),
        event.getUpdatedAt(),
        event.getRevision());
  }
}
