package com.tickeasy.identity.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.grpc.booking.HasPendingRefundsRequest;
import com.tickeasy.common.grpc.booking.HasPendingRefundsResponse;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;

class ConstraintGrpcAdapterTest {

  private final OrganizationConstraintGrpcAdapter orgAdapter =
      new OrganizationConstraintGrpcAdapter();
  private final UUID sampleId = UUID.randomUUID();

  @Test
  void accountAdapterDelegatesTicketAndRefundChecksAndPropagatesUnavailable() {
    AtomicBoolean ticketsFlag = new AtomicBoolean(true);
    AtomicBoolean refundsFlag = new AtomicBoolean(false);
    AtomicBoolean failUnavailable = new AtomicBoolean(false);

    InMemoryUnaryChannel ticketingChannel =
        new InMemoryUnaryChannel(
            (method, req) -> {
              if (failUnavailable.get()) {
                throw Status.UNAVAILABLE.withDescription("ticketing down").asRuntimeException();
              }
              HasUpcomingValidTicketsRequest request = (HasUpcomingValidTicketsRequest) req;
              assertThat(request.getBuyerAccountId()).isEqualTo(sampleId.toString());
              return HasUpcomingValidTicketsResponse.newBuilder()
                  .setHasUpcomingValidTickets(ticketsFlag.get())
                  .build();
            });

    InMemoryUnaryChannel bookingChannel =
        new InMemoryUnaryChannel(
            (method, req) -> {
              if (failUnavailable.get()) {
                throw Status.UNAVAILABLE.withDescription("booking down").asRuntimeException();
              }
              HasPendingRefundsRequest request = (HasPendingRefundsRequest) req;
              assertThat(request.getBuyerAccountId()).isEqualTo(sampleId.toString());
              return HasPendingRefundsResponse.newBuilder()
                  .setHasPendingRefunds(refundsFlag.get())
                  .build();
            });

    AccountConstraintGrpcAdapter accountAdapter =
        new AccountConstraintGrpcAdapter(ticketingChannel, bookingChannel, 3000L);

    assertThat(accountAdapter.hasUpcomingValidTickets(sampleId)).isTrue();
    assertThat(accountAdapter.hasPendingRefunds(sampleId)).isFalse();

    ticketsFlag.set(false);
    refundsFlag.set(true);
    assertThat(accountAdapter.hasUpcomingValidTickets(sampleId)).isFalse();
    assertThat(accountAdapter.hasPendingRefunds(sampleId)).isTrue();

    failUnavailable.set(true);
    assertThatThrownBy(() -> accountAdapter.hasUpcomingValidTickets(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex ->
                assertThat(((StatusRuntimeException) ex).getStatus().getCode())
                    .isEqualTo(Status.Code.UNAVAILABLE));
    assertThatThrownBy(() -> accountAdapter.hasPendingRefunds(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex ->
                assertThat(((StatusRuntimeException) ex).getStatus().getCode())
                    .isEqualTo(Status.Code.UNAVAILABLE));
  }

  @Test
  void orgAdapterFailsClosedWithUnavailableStatus() {
    assertThatThrownBy(() -> orgAdapter.hasUnfinishedEvents(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });

    assertThatThrownBy(() -> orgAdapter.hasUnsettledPayouts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });

    assertThatThrownBy(() -> orgAdapter.hasUnpaidDebts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });
  }
}
