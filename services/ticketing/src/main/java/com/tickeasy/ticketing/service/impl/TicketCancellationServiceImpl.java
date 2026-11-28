package com.tickeasy.ticketing.service.impl;

import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketCancellationService;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class TicketCancellationServiceImpl implements TicketCancellationService {

  public static final String BLOCKED_TICKET_NOT_FOUND = "TICKET_NOT_FOUND";
  public static final String BLOCKED_TICKET_ALREADY_CHECKED_IN = "TICKET_ALREADY_CHECKED_IN";
  public static final String BLOCKED_TICKET_NOT_CANCELLABLE = "TICKET_NOT_CANCELLABLE";

  private static final Set<String> CANCELLATION_REASON_TYPES =
      Set.of("SESSION_CANCELLED", "EVENT_CANCELLED", "EVENT_INTERRUPTED");

  private final TicketRepository ticketRepository;

  public static boolean isCancellationReason(String reasonType) {
    return reasonType != null && CANCELLATION_REASON_TYPES.contains(reasonType);
  }

  @Override
  @Transactional
  public PrepareCancellationResult prepareOrderCancellation(UUID orderId, UUID cancellationId) {
    List<Ticket> tickets = ticketRepository.findByOrderIdForUpdate(orderId);
    if (tickets.isEmpty()) {
      return new PrepareCancellationResult(false, BLOCKED_TICKET_NOT_FOUND, 0);
    }
    for (Ticket ticket : tickets) {
      if (ticket.getStatus() == Ticket.Status.CHECKED_IN) {
        return new PrepareCancellationResult(false, BLOCKED_TICKET_ALREADY_CHECKED_IN, 0);
      }
      if (ticket.getStatus() == Ticket.Status.VOIDED) {
        return new PrepareCancellationResult(false, BLOCKED_TICKET_NOT_CANCELLABLE, 0);
      }
    }
    List<Ticket> changed = new ArrayList<>();
    for (Ticket ticket : tickets) {
      if (ticket.getStatus() == Ticket.Status.VALID) {
        ticket.setStatus(Ticket.Status.CANCELLATION_PENDING);
        changed.add(ticket);
      }
    }
    if (!changed.isEmpty()) {
      ticketRepository.saveAll(changed);
    }
    log.info(
        "Prepared order cancellation {} for order {} ({} tickets locked)",
        cancellationId,
        orderId,
        tickets.size());
    return new PrepareCancellationResult(true, "", tickets.size());
  }

  @Override
  @Transactional
  public int revertOrderCancellation(UUID orderId, UUID cancellationId) {
    List<Ticket> tickets = ticketRepository.findByOrderIdForUpdate(orderId);
    List<Ticket> reverted = new ArrayList<>();
    for (Ticket ticket : tickets) {
      if (ticket.getStatus() == Ticket.Status.CANCELLATION_PENDING) {
        ticket.setStatus(Ticket.Status.VALID);
        reverted.add(ticket);
      }
    }
    if (!reverted.isEmpty()) {
      ticketRepository.saveAll(reverted);
    }
    log.info(
        "Reverted order cancellation {} for order {} ({} tickets restored)",
        cancellationId,
        orderId,
        reverted.size());
    return reverted.size();
  }

  @Override
  @Transactional
  public int voidOrderTickets(UUID orderId) {
    List<Ticket> tickets = ticketRepository.findByOrderIdForUpdate(orderId);
    List<Ticket> voided = new ArrayList<>();
    for (Ticket ticket : tickets) {
      if (ticket.getStatus() == Ticket.Status.VALID
          || ticket.getStatus() == Ticket.Status.CANCELLATION_PENDING) {
        ticket.setStatus(Ticket.Status.VOIDED);
        voided.add(ticket);
      }
    }
    if (!voided.isEmpty()) {
      ticketRepository.saveAll(voided);
    }
    log.info("Voided {} unused tickets for order {}", voided.size(), orderId);
    return voided.size();
  }

  @Override
  @Transactional
  public int voidUnusedTicketsForCancelledSessions(
      UUID eventId, List<UUID> sessionIds, String reasonType) {
    if (!isCancellationReason(reasonType) || sessionIds == null || sessionIds.isEmpty()) {
      return 0;
    }
    List<Ticket> tickets =
        ticketRepository.findByEventIdAndSessionIdInAndStatusInForUpdate(
            eventId, sessionIds, List.of(Ticket.Status.VALID, Ticket.Status.CANCELLATION_PENDING));
    if (tickets.isEmpty()) {
      return 0;
    }
    for (Ticket ticket : tickets) {
      ticket.setStatus(Ticket.Status.VOIDED);
    }
    ticketRepository.saveAll(tickets);
    log.info(
        "Voided {} unused tickets for event {} sessions {} ({})",
        tickets.size(),
        eventId,
        sessionIds.size(),
        reasonType);
    return tickets.size();
  }
}
