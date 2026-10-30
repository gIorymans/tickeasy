package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Organization content view; excludes locked fees and financial data. */
public record EventResponse(
    String id,
    UUID orgId,
    String categoryId,
    String slug,
    LocalizedText name,
    Venue venue,
    LocalizedText description,
    String bannerUrl,
    LocalizedText rules,
    List<Faq> faqs,
    EventStatus status,
    boolean salePaused,
    Instant saleStartAt,
    Instant saleEndAt,
    UUID createdBy,
    Instant createdAt,
    Instant updatedAt,
    Long revision) {

  /** Place where the event is held. */
  public record Venue(
      LocalizedText name,
      City city,
      LocalizedText address,
      Location location,
      Integer maxCapacity) {}

  /** City of the venue. */
  public record City(String code, LocalizedText name) {}

  /** GeoJSON point: {@code coordinates} is {@code [longitude, latitude]}. */
  public record Location(String type, List<Double> coordinates) {}

  /** One frequently asked question. */
  public record Faq(LocalizedText question, LocalizedText answer) {}
}
