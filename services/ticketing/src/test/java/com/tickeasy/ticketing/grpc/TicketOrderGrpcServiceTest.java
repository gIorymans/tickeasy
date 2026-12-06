package com.tickeasy.ticketing.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsResponse;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationResponse;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketCancellationService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TicketOrderGrpcServiceTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID BUYER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SESSION_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final Instant NOW = Instant.parse("2026-12-06T10:00:00Z");

  private TicketRepository ticketRepository;
  private TicketCancellationService ticketCancellationService;
  private BookingOrderAdapter bookingOrderAdapter;
  private CatalogSessionAdapter catalogSessionAdapter;
  private TicketOrderGrpcService grpcService;

  @BeforeEach
  void setUp() {
    ticketRepository = mock(TicketRepository.class);
    ticketCancellationService = mock(TicketCancellationService.class);
    bookingOrderAdapter = mock(BookingOrderAdapter.class);
    catalogSessionAdapter = mock(CatalogSessionAdapter.class);
    grpcService =
        new TicketOrderGrpcService(
            ticketRepository,
            ticketCancellationService,
            bookingOrderAdapter,
            catalogSessionAdapter,
            Clock.fixed(NOW, ZoneOffset.UTC));
  }

  @Test
  void prepareAndRevertOrderCancellationDelegateAndReturnCounts() {
    when(ticketCancellationService.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID))
        .thenReturn(new TicketCancellationService.PrepareCancellationResult(true, "", 3));
    when(ticketCancellationService.revertOrderCancellation(ORDER_ID, CANCELLATION_ID))
        .thenReturn(3);

    CapturingObserver<PrepareOrderCancellationResponse> prepObserver = new CapturingObserver<>();
    grpcService.prepareOrderCancellation(
        PrepareOrderCancellationRequest.newBuilder()
            .setOrderId(ORDER_ID.toString())
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        prepObserver);

    assertThat(prepObserver.completed).isTrue();
    assertThat(prepObserver.value.getAccepted()).isTrue();
    assertThat(prepObserver.value.getLockedTicketCount()).isEqualTo(3);

    CapturingObserver<RevertOrderCancellationResponse> revertObserver = new CapturingObserver<>();
    grpcService.revertOrderCancellation(
        RevertOrderCancellationRequest.newBuilder()
            .setOrderId(ORDER_ID.toString())
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        revertObserver);

    assertThat(revertObserver.completed).isTrue();
    assertThat(revertObserver.value.getRevertedTicketCount()).isEqualTo(3);
  }

  @Test
  void prepareOrderCancellationRejectsInvalidUuid() {
    CapturingObserver<PrepareOrderCancellationResponse> observer = new CapturingObserver<>();
    grpcService.prepareOrderCancellation(
        PrepareOrderCancellationRequest.newBuilder()
            .setOrderId("bad-uuid")
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        observer);

    assertThat(observer.error).isInstanceOf(StatusRuntimeException.class);
    assertThat(((StatusRuntimeException) observer.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);
  }

  @Test
  void hasUpcomingValidTicketsReturnsTrueWhenSessionNotEnded() {
    when(bookingOrderAdapter.listPaidOrderIds(BUYER_ID)).thenReturn(List.of(ORDER_ID));
    when(ticketRepository.findDistinctSessionIdsByOrderIdInAndStatus(
            List.of(ORDER_ID), Ticket.Status.VALID))
        .thenReturn(List.of(SESSION_ID));
    when(catalogSessionAdapter.getSession(SESSION_ID))
        .thenReturn(sessionEndingAt(NOW.plusSeconds(3600)));

    CapturingObserver<HasUpcomingValidTicketsResponse> observer = new CapturingObserver<>();
    grpcService.hasUpcomingValidTickets(
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        observer);

    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getHasUpcomingValidTickets()).isTrue();
  }

  @Test
  void hasUpcomingValidTicketsReturnsFalseWhenNoOrdersOrOnlyPastSessions() {
    when(bookingOrderAdapter.listPaidOrderIds(BUYER_ID)).thenReturn(List.of());

    CapturingObserver<HasUpcomingValidTicketsResponse> noOrders = new CapturingObserver<>();
    grpcService.hasUpcomingValidTickets(
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        noOrders);

    assertThat(noOrders.completed).isTrue();
    assertThat(noOrders.value.getHasUpcomingValidTickets()).isFalse();

    when(bookingOrderAdapter.listPaidOrderIds(BUYER_ID)).thenReturn(List.of(ORDER_ID));
    when(ticketRepository.findDistinctSessionIdsByOrderIdInAndStatus(
            List.of(ORDER_ID), Ticket.Status.VALID))
        .thenReturn(List.of(SESSION_ID));
    when(catalogSessionAdapter.getSession(SESSION_ID))
        .thenReturn(sessionEndingAt(NOW.minusSeconds(60)));

    CapturingObserver<HasUpcomingValidTicketsResponse> pastSession = new CapturingObserver<>();
    grpcService.hasUpcomingValidTickets(
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        pastSession);

    assertThat(pastSession.completed).isTrue();
    assertThat(pastSession.value.getHasUpcomingValidTickets()).isFalse();
  }

  @Test
  void hasUpcomingValidTicketsRejectsInvalidUuidAndFailsClosedWhenDownstreamUnavailable() {
    CapturingObserver<HasUpcomingValidTicketsResponse> badUuid = new CapturingObserver<>();
    grpcService.hasUpcomingValidTickets(
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId("not-a-uuid").build(),
        badUuid);

    assertThat(badUuid.error).isInstanceOf(StatusRuntimeException.class);
    assertThat(((StatusRuntimeException) badUuid.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);

    when(bookingOrderAdapter.listPaidOrderIds(BUYER_ID))
        .thenThrow(new TicketException(ErrorCode.TICKET_BOOKING_UNAVAILABLE));

    CapturingObserver<HasUpcomingValidTicketsResponse> unavailable = new CapturingObserver<>();
    grpcService.hasUpcomingValidTickets(
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        unavailable);

    assertThat(unavailable.error).isInstanceOf(StatusRuntimeException.class);
    assertThat(((StatusRuntimeException) unavailable.error).getStatus().getCode())
        .isEqualTo(Status.Code.UNAVAILABLE);
  }

  private static SessionSchedule sessionEndingAt(Instant endsAt) {
    return new SessionSchedule(
        SESSION_ID,
        UUID.randomUUID(),
        endsAt.minusSeconds(7200),
        endsAt,
        endsAt.minusSeconds(10800),
        endsAt,
        "SCHEDULED",
        null,
        null,
        "PUBLISHED",
        null,
        null,
        null,
        null);
  }

  private static final class CapturingObserver<T> implements StreamObserver<T> {
    private T value;
    private Throwable error;
    private boolean completed;

    @Override
    public void onNext(T value) {
      this.value = value;
    }

    @Override
    public void onError(Throwable t) {
      this.error = t;
    }

    @Override
    public void onCompleted() {
      this.completed = true;
    }
  }
}
