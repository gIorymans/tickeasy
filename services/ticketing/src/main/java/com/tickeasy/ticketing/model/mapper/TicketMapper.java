package com.tickeasy.ticketing.model.mapper;

import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.TicketDetailResponse;
import com.tickeasy.ticketing.model.dto.TicketSummaryResponse;
import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Maps issued tickets and the current session schedule from Catalog to buyer API responses; the QR
 * key never goes through this mapper.
 */
@Component
public class TicketMapper {

  public TicketSummaryResponse toSummary(Ticket ticket, SessionSchedule session) {
    return new TicketSummaryResponse(
        text(ticket.getId()),
        text(ticket.getOrderId()),
        text(ticket.getEventId()),
        session.eventName(),
        session.eventSlug(),
        session.eventStatus(),
        session.venueName(),
        session.venueAddress(),
        session.venueLocation(),
        session.cityName(),
        text(ticket.getSessionId()),
        ticket.getTicketClassName(),
        ticket.getSeatLabel(),
        ticket.getStatus(),
        session.startsAt(),
        session.endsAt(),
        session.status(),
        session.checkinOpensAt(),
        session.checkinClosesAt(),
        ticket.getIssuedAt(),
        ticket.getCheckedInAt());
  }

  public TicketDetailResponse toDetail(Ticket ticket, SessionSchedule session, Instant serverTime) {
    TicketDetailResponse.Recipient recipient =
        new TicketDetailResponse.Recipient(
            ticket.getCustomerName(), ticket.getCustomerPhone(), ticket.getCustomerEmail());
    return new TicketDetailResponse(
        text(ticket.getId()),
        text(ticket.getOrderId()),
        text(ticket.getOrderItemId()),
        text(ticket.getEventId()),
        session.eventName(),
        session.eventSlug(),
        session.eventStatus(),
        session.venueName(),
        session.venueAddress(),
        session.venueLocation(),
        session.cityName(),
        text(ticket.getSessionId()),
        ticket.getTicketClassName(),
        ticket.getSeatLabel(),
        ticket.getStatus(),
        session.startsAt(),
        session.endsAt(),
        session.status(),
        session.checkinOpensAt(),
        session.checkinClosesAt(),
        ticket.getIssuedAt(),
        ticket.getCheckedInAt(),
        recipient,
        serverTime);
  }

  private String text(UUID id) {
    return id == null ? null : id.toString();
  }
}
