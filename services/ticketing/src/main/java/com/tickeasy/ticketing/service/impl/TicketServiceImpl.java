package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.BookingOrderAdapter;
import com.tickeasy.ticketing.grpc.CatalogSessionAdapter;
import com.tickeasy.ticketing.model.dto.ListMyTicketsRequest;
import com.tickeasy.ticketing.model.dto.QrCredentialResponse;
import com.tickeasy.ticketing.model.dto.QrState;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.TicketDetailResponse;
import com.tickeasy.ticketing.model.dto.TicketPageResponse;
import com.tickeasy.ticketing.model.dto.TicketSummaryResponse;
import com.tickeasy.ticketing.model.dto.TicketTimeframe;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.model.mapper.TicketMapper;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Buyer ticket reads (dynamic-qr-flow.md 1.1). Ownership comes from Booking (GetOrder,
 * ListBuyerOrderIds) and session times from Catalog (GetSession); neither is copied into tickets.
 * No transaction is opened so that no database connection is held during the gRPC calls.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketServiceImpl implements TicketService {

  private final TicketRepository ticketRepository;
  private final TicketMapper ticketMapper;
  private final QrCredentialProperties qrProperties;
  private final BookingOrderAdapter bookingOrderAdapter;
  private final CatalogSessionAdapter catalogSessionAdapter;
  private final Clock clock;

  /**
   * Loads every ticket of the buyer's paid orders, then filters, sorts and pages them in memory
   * because the tab depends on session times that only Catalog holds. A buyer owns few tickets
   * (per-account limit per event), so the whole set stays small.
   */
  @Override
  public TicketPageResponse listMyTickets(UUID buyerAccountId, ListMyTicketsRequest request) {
    int page = request.getPage();
    int size = request.getSize();
    List<UUID> orderIds = bookingOrderAdapter.listPaidOrderIds(buyerAccountId);
    if (orderIds.isEmpty()) {
      return TicketPageResponse.of(List.of(), page, size, 0, clock.instant());
    }

    List<Ticket> tickets = ticketRepository.findByOrderIdIn(orderIds);
    Map<UUID, SessionSchedule> sessions = loadSessions(tickets);
    Instant now = clock.instant();
    TicketTimeframe timeframe = request.resolvedTimeframe();

    List<TicketSummaryResponse> inTab = new ArrayList<>();
    for (Ticket ticket : tickets) {
      SessionSchedule session = sessions.get(ticket.getSessionId());
      boolean ended = session.endsAt().isBefore(now);
      boolean wanted = timeframe == TicketTimeframe.PAST ? ended : !ended;
      if (wanted) {
        inTab.add(ticketMapper.toSummary(ticket, session));
      }
    }
    inTab.sort(tabOrder(timeframe));

    long from = (long) page * size;
    List<TicketSummaryResponse> content = List.of();
    if (from < inTab.size()) {
      int to = (int) Math.min(from + size, inTab.size());
      content = List.copyOf(inTab.subList((int) from, to));
    }
    return TicketPageResponse.of(content, page, size, inTab.size(), now);
  }

  @Override
  public TicketDetailResponse getMyTicket(UUID buyerAccountId, UUID ticketId) {
    Ticket ticket = loadOwnedTicket(buyerAccountId, ticketId);
    SessionSchedule session = catalogSessionAdapter.getSession(ticket.getSessionId());
    return ticketMapper.toDetail(ticket, session, clock.instant());
  }

  @Override
  public QrCredentialResponse getQrCredential(UUID buyerAccountId, UUID ticketId) {
    Ticket ticket = loadOwnedTicket(buyerAccountId, ticketId);
    Instant now = clock.instant();
    String id = ticket.getId().toString();

    switch (ticket.getStatus()) {
      case CHECKED_IN -> {
        return new QrCredentialResponse(
            id, QrState.USED, null, null, null, null, ticket.getCheckedInAt(), now);
      }
        // A ticket being cancelled can no longer be checked in (ticketing-service.md 3.1), so it is
        // shown as voided and gets no key.
      case VOIDED, CANCELLATION_PENDING -> {
        return new QrCredentialResponse(id, QrState.VOIDED, null, null, null, null, null, now);
      }
      case VALID -> {
        // Catalog is asked only for VALID tickets, as in dynamic-qr-flow.md 1.1.
        SessionSchedule session = catalogSessionAdapter.getSession(ticket.getSessionId());
        return validTicketCredential(ticket, session, now);
      }
      default -> throw new IllegalStateException("Unknown ticket status " + ticket.getStatus());
    }
  }

  private QrCredentialResponse validTicketCredential(
      Ticket ticket, SessionSchedule session, Instant now) {
    String id = ticket.getId().toString();
    Instant availableAt = session.startsAt().minus(qrProperties.getDisplayLeadTime());
    if (now.isBefore(availableAt)) {
      return new QrCredentialResponse(id, QrState.LOCKED, null, null, null, availableAt, null, now);
    }
    if (now.isAfter(session.checkinClosesAt())) {
      return new QrCredentialResponse(id, QrState.EXPIRED, null, null, null, null, null, now);
    }
    return new QrCredentialResponse(
        id,
        QrState.ACTIVE,
        ticket.getQrSecretHash(),
        qrProperties.getStepSeconds(),
        session.checkinClosesAt(),
        null,
        null,
        now);
  }

  /** One GetSession per distinct session of the buyer's tickets. */
  private Map<UUID, SessionSchedule> loadSessions(List<Ticket> tickets) {
    Map<UUID, SessionSchedule> sessions = new HashMap<>();
    for (Ticket ticket : tickets) {
      UUID sessionId = ticket.getSessionId();
      if (!sessions.containsKey(sessionId)) {
        sessions.put(sessionId, catalogSessionAdapter.getSession(sessionId));
      }
    }
    return sessions;
  }

  /** Upcoming: nearest session first; past: latest session first; ties by ticket id. */
  private Comparator<TicketSummaryResponse> tabOrder(TicketTimeframe timeframe) {
    Comparator<TicketSummaryResponse> byStart =
        Comparator.comparing(TicketSummaryResponse::sessionStartsAt);
    if (timeframe == TicketTimeframe.PAST) {
      byStart = byStart.reversed();
    }
    return byStart.thenComparing(TicketSummaryResponse::id);
  }

  /**
   * Tells a missing ticket apart from one of another buyer, as dynamic-qr-flow.md 1.1 does. The
   * owner is {@code orders.buyer_account_id} read from Booking; an order Booking does not know
   * proves no ownership, so it is denied.
   */
  private Ticket loadOwnedTicket(UUID buyerAccountId, UUID ticketId) {
    Ticket ticket =
        ticketRepository
            .findById(ticketId)
            .orElseThrow(() -> new TicketException(ErrorCode.TICKET_NOT_FOUND));
    Optional<UUID> owner = bookingOrderAdapter.findBuyerAccountId(ticket.getOrderId());
    if (owner.isEmpty()) {
      log.warn("Booking has no order {} of ticket {}", ticket.getOrderId(), ticketId);
      throw new TicketException(ErrorCode.TICKET_ACCESS_DENIED);
    }
    if (!owner.get().equals(buyerAccountId)) {
      throw new TicketException(ErrorCode.TICKET_ACCESS_DENIED);
    }
    return ticket;
  }
}
