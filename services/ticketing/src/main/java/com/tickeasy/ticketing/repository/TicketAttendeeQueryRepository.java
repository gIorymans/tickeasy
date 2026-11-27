package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface TicketAttendeeQueryRepository {

  Page<Ticket> findAttendees(
      UUID eventId,
      UUID sessionId,
      String ticketClassName,
      Ticket.Status status,
      String query,
      Pageable pageable);

  List<Ticket> findAttendeesBatch(
      UUID eventId,
      UUID sessionId,
      String ticketClassName,
      Ticket.Status status,
      String query,
      Instant afterIssuedAt,
      UUID afterId,
      int limit);
}
