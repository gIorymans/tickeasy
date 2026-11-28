package com.tickeasy.ticketing.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketCancellationService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TicketCancellationServiceImplTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID EVENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SESSION_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");

  private TicketRepository ticketRepository;
  private TicketCancellationServiceImpl service;

  @BeforeEach
  void setUp() {
    ticketRepository = mock(TicketRepository.class);
    service = new TicketCancellationServiceImpl(ticketRepository);
  }

  @Test
  void prepareOrderCancellationLocksValidTicketsAndIsIdempotent() {
    Ticket t1 = ticket(Ticket.Status.VALID);
    Ticket t2 = ticket(Ticket.Status.CANCELLATION_PENDING);
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(List.of(t1, t2));

    TicketCancellationService.PrepareCancellationResult result =
        service.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);

    assertThat(result.accepted()).isTrue();
    assertThat(result.blockedReason()).isEmpty();
    assertThat(result.lockedTicketCount()).isEqualTo(2);
    assertThat(t1.getStatus()).isEqualTo(Ticket.Status.CANCELLATION_PENDING);
    assertThat(t2.getStatus()).isEqualTo(Ticket.Status.CANCELLATION_PENDING);
    verify(ticketRepository).saveAll(List.of(t1));

    TicketCancellationService.PrepareCancellationResult replay =
        service.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(replay.accepted()).isTrue();
    assertThat(replay.lockedTicketCount()).isEqualTo(2);
  }

  @Test
  void prepareOrderCancellationRejectsWhenCheckedInVoidedOrMissing() {
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(List.of());
    TicketCancellationService.PrepareCancellationResult missing =
        service.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(missing.accepted()).isFalse();
    assertThat(missing.blockedReason()).isEqualTo("TICKET_NOT_FOUND");

    Ticket valid = ticket(Ticket.Status.VALID);
    Ticket checkedIn = ticket(Ticket.Status.CHECKED_IN);
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(List.of(valid, checkedIn));
    TicketCancellationService.PrepareCancellationResult checked =
        service.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(checked.accepted()).isFalse();
    assertThat(checked.blockedReason()).isEqualTo("TICKET_ALREADY_CHECKED_IN");
    assertThat(valid.getStatus()).isEqualTo(Ticket.Status.VALID);
    verify(ticketRepository, never()).saveAll(anyList());

    Ticket voided = ticket(Ticket.Status.VOIDED);
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(List.of(voided));
    TicketCancellationService.PrepareCancellationResult voidedRes =
        service.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(voidedRes.accepted()).isFalse();
    assertThat(voidedRes.blockedReason()).isEqualTo("TICKET_NOT_CANCELLABLE");
  }

  @Test
  void revertOrderCancellationRestoresOnlyCancellationPendingTickets() {
    Ticket pending = ticket(Ticket.Status.CANCELLATION_PENDING);
    Ticket checkedIn = ticket(Ticket.Status.CHECKED_IN);
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(List.of(pending, checkedIn));

    int reverted = service.revertOrderCancellation(ORDER_ID, CANCELLATION_ID);

    assertThat(reverted).isEqualTo(1);
    assertThat(pending.getStatus()).isEqualTo(Ticket.Status.VALID);
    assertThat(checkedIn.getStatus()).isEqualTo(Ticket.Status.CHECKED_IN);
    verify(ticketRepository).saveAll(List.of(pending));
  }

  @Test
  void voidOrderTicketsVoidsUnusedTicketsAndPreservesCheckedIn() {
    Ticket valid = ticket(Ticket.Status.VALID);
    Ticket pending = ticket(Ticket.Status.CANCELLATION_PENDING);
    Ticket checkedIn = ticket(Ticket.Status.CHECKED_IN);
    Ticket alreadyVoided = ticket(Ticket.Status.VOIDED);
    when(ticketRepository.findByOrderIdForUpdate(ORDER_ID))
        .thenReturn(List.of(valid, pending, checkedIn, alreadyVoided));

    int voided = service.voidOrderTickets(ORDER_ID);

    assertThat(voided).isEqualTo(2);
    assertThat(valid.getStatus()).isEqualTo(Ticket.Status.VOIDED);
    assertThat(pending.getStatus()).isEqualTo(Ticket.Status.VOIDED);
    assertThat(checkedIn.getStatus()).isEqualTo(Ticket.Status.CHECKED_IN);
    verify(ticketRepository).saveAll(List.of(valid, pending));
  }

  @Test
  void voidUnusedTicketsForCancelledSessionsSkipsCompensationAndVoidsCancellationReasons() {
    int compensationCount =
        service.voidUnusedTicketsForCancelledSessions(
            EVENT_ID, List.of(SESSION_ID), "ORGANIZER_COMPENSATION");
    assertThat(compensationCount).isZero();
    verify(ticketRepository, never())
        .findByEventIdAndSessionIdInAndStatusInForUpdate(
            EVENT_ID,
            List.of(SESSION_ID),
            List.of(Ticket.Status.VALID, Ticket.Status.CANCELLATION_PENDING));

    Ticket valid = ticket(Ticket.Status.VALID);
    when(ticketRepository.findByEventIdAndSessionIdInAndStatusInForUpdate(
            EVENT_ID,
            List.of(SESSION_ID),
            List.of(Ticket.Status.VALID, Ticket.Status.CANCELLATION_PENDING)))
        .thenReturn(List.of(valid));

    int cancelledCount =
        service.voidUnusedTicketsForCancelledSessions(
            EVENT_ID, List.of(SESSION_ID), "SESSION_CANCELLED");

    assertThat(cancelledCount).isEqualTo(1);
    assertThat(valid.getStatus()).isEqualTo(Ticket.Status.VOIDED);
    verify(ticketRepository).saveAll(List.of(valid));
  }

  private static Ticket ticket(Ticket.Status status) {
    return Ticket.builder()
        .id(UUID.randomUUID())
        .orderId(ORDER_ID)
        .orderItemId(UUID.randomUUID())
        .eventId(EVENT_ID)
        .sessionId(SESSION_ID)
        .customerPhone("0901234567")
        .qrSecretHash("secret")
        .status(status)
        .build();
  }
}
