package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.search.EventSearchDocument;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.stereotype.Component;

/** Maps search documents and event documents to the public API representation. */
@Component
public class PublicEventMapper {
  private static final String CURRENCY = "VND";

  /** Maps an indexed event; session counters are evaluated against {@code now}. */
  public PublicEventSummaryResponse toSummary(EventSearchDocument doc, Instant now) {
    List<Instant> upcoming =
        doc.getSessionStartsAt() == null
            ? List.of()
            : doc.getSessionStartsAt().stream()
                .filter(Objects::nonNull)
                .filter(start -> !start.isBefore(now))
                .sorted()
                .toList();
    PublicEventSummaryResponse.Category category =
        new PublicEventSummaryResponse.Category(
            doc.getCategoryId(),
            doc.getCategorySlug(),
            new LocalizedText(doc.getCategoryNameVi(), doc.getCategoryNameEn()));
    PublicEventSummaryResponse.City city =
        new PublicEventSummaryResponse.City(
            doc.getCityCode(), new LocalizedText(doc.getCityNameVi(), doc.getCityNameEn()));
    PublicEventSummaryResponse.Venue venue =
        new PublicEventSummaryResponse.Venue(
            new LocalizedText(doc.getVenueNameVi(), doc.getVenueNameEn()), city);
    return new PublicEventSummaryResponse(
        doc.getEventId(),
        doc.getSlug(),
        new LocalizedText(doc.getNameVi(), doc.getNameEn()),
        category,
        venue,
        doc.getBannerUrl(),
        // Only published events are indexed.
        EventStatus.PUBLISHED,
        doc.isSalePaused(),
        doc.isFeatured(),
        doc.getMinPrice(),
        doc.getMaxPrice(),
        CURRENCY,
        upcoming.isEmpty() ? null : upcoming.getFirst(),
        upcoming.size());
  }

  /** Maps a suggestion hit; only the fields fetched by the suggestion query are read. */
  public PublicEventSuggestionResponse toSuggestion(EventSearchDocument doc) {
    return new PublicEventSuggestionResponse(
        doc.getEventId(), doc.getSlug(), new LocalizedText(doc.getNameVi(), doc.getNameEn()));
  }

  /**
   * Maps the event document with its category, sessions and the seat-map template used to resolve
   * zone names.
   */
  public PublicEventDetailResponse toDetail(
      Event event, Category category, List<EventSession> sessions, SeatMap template) {
    Map<String, SeatMap.Zone> zones = new HashMap<>();
    if (template != null && template.getZones() != null) {
      for (SeatMap.Zone zone : template.getZones()) {
        if (zone.getId() != null) {
          zones.putIfAbsent(zone.getId(), zone);
        }
      }
    }
    PublicEventDetailResponse.Category categoryResponse = null;
    if (category != null) {
      categoryResponse =
          new PublicEventDetailResponse.Category(
              category.getId().toHexString(), category.getSlug(), text(category.getName()));
    }
    List<PublicEventDetailResponse.Faq> faqs =
        event.getFaqs() == null ? List.of() : event.getFaqs().stream().map(this::faq).toList();
    List<PublicEventDetailResponse.TicketType> ticketTypes =
        event.getTicketClasses() == null
            ? List.of()
            : event.getTicketClasses().stream()
                .map(ticket -> ticketType(ticket, zones, event))
                .toList();
    List<PublicEventDetailResponse.Session> sessionResponses =
        sessions.stream().map(this::session).toList();
    return new PublicEventDetailResponse(
        event.getId().toString(),
        event.getSlug(),
        text(event.getName()),
        categoryResponse,
        venue(event.getVenue()),
        text(event.getDescription()),
        event.getBannerUrl(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getStatus(),
        event.isSalePaused(),
        event.isFeatured(),
        event.getMinPrice(),
        event.getMaxPrice(),
        CURRENCY,
        text(event.getRules()),
        refundPolicy(event.getRefundPolicy()),
        faqs,
        ticketTypes,
        sessionResponses,
        salesPolicy(event.getSalesPolicy()),
        cancellation(event.getCancellation()),
        event.getUpdatedAt());
  }

  private LocalizedText text(Category.LocalizedString value) {
    return value == null ? null : new LocalizedText(value.getVi(), value.getEn());
  }

  private PublicEventDetailResponse.Faq faq(Event.Faq faq) {
    return new PublicEventDetailResponse.Faq(text(faq.getQuestion()), text(faq.getAnswer()));
  }

  private PublicEventDetailResponse.Venue venue(Event.Venue venue) {
    if (venue == null) {
      return null;
    }
    Event.City city = venue.getCity();
    Event.GeoPoint point = venue.getLocation();
    return new PublicEventDetailResponse.Venue(
        text(venue.getName()),
        city == null
            ? null
            : new PublicEventDetailResponse.City(city.getCode(), text(city.getName())),
        text(venue.getAddress()),
        point == null
            ? null
            : new PublicEventDetailResponse.Location(
                point.getType(),
                point.getCoordinates() == null ? List.of() : List.copyOf(point.getCoordinates())));
  }

  private PublicEventDetailResponse.RefundPolicy refundPolicy(Event.RefundPolicy policy) {
    if (policy == null) {
      return null;
    }
    return new PublicEventDetailResponse.RefundPolicy(
        policy.getType(),
        policy.getVersion(),
        text(policy.getDescription()),
        policy.getTiers() == null
            ? List.of()
            : policy.getTiers().stream()
                .map(
                    tier ->
                        new PublicEventDetailResponse.RefundTier(
                            tier.getMinHoursBeforeSession(), tier.getRefundRateBp()))
                .toList());
  }

  private PublicEventDetailResponse.TicketType ticketType(
      Event.TicketClass ticket, Map<String, SeatMap.Zone> zones, Event event) {
    List<PublicEventDetailResponse.Zone> ticketZones = new ArrayList<>();
    if (ticket.getZones() != null) {
      for (String id : ticket.getZones()) {
        SeatMap.Zone zone = zones.get(id);
        PublicEventDetailResponse.Zone response =
            new PublicEventDetailResponse.Zone(
                id,
                zone == null ? null : zone.getName(),
                zone == null ? null : zone.getColor(),
                zone == null || zone.getType() == null ? null : zone.getType().name());
        ticketZones.add(response);
      }
    }
    List<PublicEventDetailResponse.PriceTier> priceTiers =
        ticket.getPriceTiers() == null
            ? List.of()
            : ticket.getPriceTiers().stream().map(this::priceTier).toList();
    Event.GroupDiscount discount =
        ticket.getGroupDiscounts() == null || ticket.getGroupDiscounts().isEmpty()
            ? null
            : ticket.getGroupDiscounts().getFirst();
    return new PublicEventDetailResponse.TicketType(
        ticket.getId(),
        text(ticket.getName()),
        ticket.getPrice(),
        CURRENCY,
        ticket.getSeatType(),
        List.copyOf(ticketZones),
        ticket.getMaxPerOrder(),
        // Sales open for the whole event at once; older per-type windows are not shown.
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        priceTiers,
        discount == null
            ? null
            : new PublicEventDetailResponse.GroupDiscount(
                discount.getId() == null ? null : discount.getId().toHexString(),
                discount.getMinQuantity(),
                discount.getDiscountType(),
                discount.getDiscountRateBp(),
                discount.getDiscountAmount()));
  }

  private PublicEventDetailResponse.PriceTier priceTier(Event.PriceTier tier) {
    return new PublicEventDetailResponse.PriceTier(
        tier.getId() == null ? null : tier.getId().toHexString(),
        tier.getType(),
        tier.getPrice(),
        tier.getStartsAt(),
        tier.getEndsAt(),
        tier.getQuantity());
  }

  private PublicEventDetailResponse.Session session(EventSession session) {
    return new PublicEventDetailResponse.Session(
        session.getId(),
        session.getSessionNo(),
        session.getStartsAt(),
        session.getEndsAt(),
        session.getStatus());
  }

  private PublicEventDetailResponse.SalesPolicy salesPolicy(Event.SalesPolicy policy) {
    return policy == null
        ? new PublicEventDetailResponse.SalesPolicy(null, false, false)
        : new PublicEventDetailResponse.SalesPolicy(
            policy.getMaxTicketsPerAccount(),
            policy.isWaitingRoomEnabled(),
            policy.isRecipientIdentityRequired());
  }

  private PublicEventDetailResponse.Cancellation cancellation(Event.CancellationInfo info) {
    return info == null
        ? null
        : new PublicEventDetailResponse.Cancellation(
            info.getCancelledAt(), info.getAnnouncementText());
  }
}
