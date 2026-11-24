package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.dto.event.EventCityRequest;
import com.tickeasy.catalog.model.dto.event.EventFaqRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSummaryResponse;
import com.tickeasy.catalog.model.dto.event.EventVenueRequest;
import com.tickeasy.catalog.model.dto.event.GeoPointRequest;
import com.tickeasy.catalog.model.dto.event.PatchEventRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.common.enums.EventStatus;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps event documents to organization API representations and requests to new documents. */
@Component
@RequiredArgsConstructor
public class EventMapper {
  private final LocalizedTextMapper texts;

  /** Overwrites only the content fields present in the patch; {@code categoryId} is pre-checked. */
  public void applyPatch(Event event, PatchEventRequest patch, ObjectId categoryId) {
    if (patch.getName() != null) {
      event.setName(texts.toEntity(patch.getName()));
    }
    if (patch.getContentLocale() != null) {
      event.setContentLocale(patch.getContentLocale());
    }
    if (categoryId != null) {
      event.setCategoryId(categoryId);
    }
    if (patch.getVenue() != null) {
      event.setVenue(toVenue(patch.getVenue()));
    }
    if (patch.getDescription() != null) {
      event.setDescription(texts.toEntity(patch.getDescription()));
    }
    if (patch.getRules() != null) {
      event.setRules(texts.toEntity(patch.getRules()));
    }
    if (patch.getFaqs() != null) {
      event.setFaqs(patch.getFaqs().stream().map(this::toFaq).toList());
    }
  }

  /** Builds a new draft; lifecycle, ownership and revision are fixed by the server. */
  public Event toNewEvent(
      UUID id,
      UUID organizationId,
      UUID creatorId,
      String slug,
      ObjectId categoryId,
      CreateEventRequest request) {
    return Event.builder()
        .id(id)
        .orgId(organizationId)
        .createdBy(creatorId)
        .slug(slug)
        .categoryId(categoryId)
        .status(EventStatus.DRAFT)
        .revision(0L)
        .name(texts.toEntity(request.getName()))
        .contentLocale(request.getContentLocale() == null ? "vi" : request.getContentLocale())
        .venue(toVenue(request.getVenue()))
        .description(texts.toEntity(request.getDescription()))
        .rules(texts.toEntity(request.getRules()))
        .faqs(
            request.getFaqs() == null
                ? List.of()
                : request.getFaqs().stream().map(this::toFaq).toList())
        .ticketClasses(List.of())
        .build();
  }

  /** Projects only fields visible to every active organization member. */
  public EventSummaryResponse toSummary(Event event, List<EventSession> sessions) {
    EventResponse.Venue venue = toVenueResponse(event.getVenue());
    return new EventSummaryResponse(
        event.getId(),
        event.getSlug(),
        texts.toResponse(event.getName()),
        event.getBannerUrl(),
        event.getStatus(),
        event.isSalePaused(),
        event.getCategoryId() == null ? null : event.getCategoryId().toHexString(),
        venue == null ? null : new EventSummaryResponse.Venue(venue.name(), venue.city()),
        sessions.stream()
            .map(
                session ->
                    new EventSummaryResponse.Session(
                        session.getId(), session.getStartsAt(), session.getStatus()))
            .toList());
  }

  /** Converts identifiers explicitly rather than serializing BSON objects. */
  public EventResponse toResponse(Event event) {
    return new EventResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getCategoryId() == null ? null : event.getCategoryId().toHexString(),
        event.getSlug(),
        texts.toResponse(event.getName()),
        event.getContentLocale() == null ? "vi" : event.getContentLocale(),
        toVenueResponse(event.getVenue()),
        texts.toResponse(event.getDescription()),
        event.getBannerUrl(),
        event.getSeatMapTemplateId() == null ? null : event.getSeatMapTemplateId().toHexString(),
        event.getCustomZones() == null
            ? List.of()
            : event.getCustomZones().stream()
                .map(
                    zone ->
                        new EventResponse.CustomZone(
                            zone.getId(), zone.getName(), zone.getColor(), zone.getCapacity()))
                .toList(),
        texts.toResponse(event.getRules()),
        event.getFaqs() == null
            ? List.of()
            : event.getFaqs().stream()
                .map(
                    faq ->
                        new EventResponse.Faq(
                            texts.toResponse(faq.getQuestion()), texts.toResponse(faq.getAnswer())))
                .toList(),
        event.getStatus(),
        event.isSalePaused(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getCreatedBy(),
        event.getCreatedAt(),
        event.getUpdatedAt(),
        event.getRevision(),
        event.getStatus() == EventStatus.REJECTED && event.getApproval() != null
            ? event.getApproval().getReviewNote()
            : null);
  }

  public Event.Venue toVenue(EventVenueRequest request) {
    if (request == null) {
      return null;
    }
    EventCityRequest city = request.getCity();
    GeoPointRequest location = request.getLocation();
    Event.City eventCity =
        city == null
            ? null
            : Event.City.builder()
                .code(city.getCode())
                .name(texts.toEntity(city.getName()))
                .build();
    Event.GeoPoint eventLocation =
        location == null
            ? null
            : Event.GeoPoint.builder()
                .type(location.getType())
                .coordinates(List.copyOf(location.getCoordinates()))
                .build();
    return Event.Venue.builder()
        .name(texts.toEntity(request.getName()))
        .city(eventCity)
        .address(texts.toEntity(request.getAddress()))
        .location(eventLocation)
        .maxCapacity(request.getMaxCapacity())
        .build();
  }

  private Event.Faq toFaq(EventFaqRequest request) {
    return Event.Faq.builder()
        .question(texts.toEntity(request.getQuestion()))
        .answer(texts.toEntity(request.getAnswer()))
        .build();
  }

  private EventResponse.Venue toVenueResponse(Event.Venue venue) {
    if (venue == null) {
      return null;
    }
    Event.City city = venue.getCity();
    Event.GeoPoint location = venue.getLocation();
    return new EventResponse.Venue(
        texts.toResponse(venue.getName()),
        city == null
            ? null
            : new EventResponse.City(city.getCode(), texts.toResponse(city.getName())),
        texts.toResponse(venue.getAddress()),
        location == null
            ? null
            : new EventResponse.Location(location.getType(), location.getCoordinates()),
        venue.getMaxCapacity());
  }
}
