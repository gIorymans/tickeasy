package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeaturedEvent;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Maps a featured placement and its event to the admin response. */
@Component
public class FeaturedEventMapper {

  /**
   * @param organizationName display name from Identity, null if unavailable
   * @param nextSessionStartsAt nearest upcoming non-cancelled session start, null if none
   */
  public FeaturedEventResponse toResponse(
      FeaturedEvent featured, Event event, String organizationName, Instant nextSessionStartsAt) {
    LocalizedText name = null;
    if (event.getName() != null) {
      name = new LocalizedText(event.getName().getVi(), event.getName().getEn());
    }
    String orgId = event.getOrgId() == null ? null : event.getOrgId().toString();
    FeaturedEventResponse.Organization organization =
        new FeaturedEventResponse.Organization(orgId, organizationName);
    return new FeaturedEventResponse(
        event.getId().toString(),
        event.getSlug(),
        name,
        event.getBannerUrl(),
        organization,
        event.getStatus(),
        event.isSalePaused(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        nextSessionStartsAt,
        featured.getDisplayOrder(),
        featured.getFeaturedAt());
  }
}
