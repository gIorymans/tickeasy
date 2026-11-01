package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventSessionStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Stable JSON shape for the event overview tab: ticket inventory, sessions and sales figures. */
public record EventOverviewResponse(
    String eventId,
    Instant salesOpenAt,
    LocalDate salesFrom,
    LocalDate salesThrough,
    Instant updatedAt,
    Instant serverTime,
    String currency,
    List<TicketClass> ticketClasses,
    List<Inventory> inventory,
    List<DailySales> dailySales,
    List<Session> sessions) {

  /** Ticket class shown as one row of the report. */
  public record TicketClass(String id, LocalizedText name, Long price) {}

  /** Stock and sales of one ticket class in one session. */
  public record Inventory(
      String sessionId,
      String ticketClassId,
      Integer totalQuantity,
      Integer ticketsSold,
      Long grossAmount,
      Integer ticketsRefunded) {}

  /** Sales of one ticket class on one day. */
  public record DailySales(
      String ticketClassId, LocalDate salesDate, Integer ticketsSold, Long grossAmount) {}

  /** Schedule and check-in progress of one session. */
  public record Session(
      String id,
      Instant startsAt,
      EventSessionStatus status,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      Integer totalTickets,
      Integer checkedInTickets,
      Instant updatedAt) {}
}
