package com.tickeasy.identity.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsRequest;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsResponse;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsRequest;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsResponse;
import com.tickeasy.common.grpc.booking.HasPendingRefundsRequest;
import com.tickeasy.common.grpc.booking.HasPendingRefundsResponse;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsRequest;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsResponse;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;

class ConstraintGrpcAdapterTest {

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
  void orgAdapterDelegatesClosureChecksAndPropagatesUnavailable() {
    AtomicBoolean eventsFlag = new AtomicBoolean(true);
    AtomicBoolean payoutsFlag = new AtomicBoolean(false);
    AtomicBoolean debtsFlag = new AtomicBoolean(true);
    AtomicBoolean failUnavailable = new AtomicBoolean(false);

    InMemoryUnaryChannel catalogChannel =
        new InMemoryUnaryChannel(
            (method, req) -> {
              if (failUnavailable.get()) {
                throw Status.UNAVAILABLE.withDescription("catalog down").asRuntimeException();
              }
              HasUnfinishedEventsRequest request = (HasUnfinishedEventsRequest) req;
              assertThat(request.getOrganizationId()).isEqualTo(sampleId.toString());
              return HasUnfinishedEventsResponse.newBuilder()
                  .setHasUnfinishedEvents(eventsFlag.get())
                  .build();
            });

    InMemoryUnaryChannel analyticsChannel =
        new InMemoryUnaryChannel(
            (method, req) -> {
              if (failUnavailable.get()) {
                throw Status.UNAVAILABLE.withDescription("analytics down").asRuntimeException();
              }
              if (method.endsWith("/HasUnsettledPayouts")) {
                HasUnsettledPayoutsRequest request = (HasUnsettledPayoutsRequest) req;
                assertThat(request.getOrganizationId()).isEqualTo(sampleId.toString());
                return HasUnsettledPayoutsResponse.newBuilder()
                    .setHasUnsettledPayouts(payoutsFlag.get())
                    .build();
              }
              HasUnpaidDebtsRequest request = (HasUnpaidDebtsRequest) req;
              assertThat(request.getOrganizationId()).isEqualTo(sampleId.toString());
              return HasUnpaidDebtsResponse.newBuilder().setHasUnpaidDebts(debtsFlag.get()).build();
            });

    OrganizationConstraintGrpcAdapter orgAdapter =
        new OrganizationConstraintGrpcAdapter(catalogChannel, analyticsChannel, 3000L);

    assertThat(orgAdapter.hasUnfinishedEvents(sampleId)).isTrue();
    assertThat(orgAdapter.hasUnsettledPayouts(sampleId)).isFalse();
    assertThat(orgAdapter.hasUnpaidDebts(sampleId)).isTrue();

    eventsFlag.set(false);
    payoutsFlag.set(true);
    debtsFlag.set(false);
    assertThat(orgAdapter.hasUnfinishedEvents(sampleId)).isFalse();
    assertThat(orgAdapter.hasUnsettledPayouts(sampleId)).isTrue();
    assertThat(orgAdapter.hasUnpaidDebts(sampleId)).isFalse();

    failUnavailable.set(true);
    assertThatThrownBy(() -> orgAdapter.hasUnfinishedEvents(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex ->
                assertThat(((StatusRuntimeException) ex).getStatus().getCode())
                    .isEqualTo(Status.Code.UNAVAILABLE));
    assertThatThrownBy(() -> orgAdapter.hasUnsettledPayouts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex ->
                assertThat(((StatusRuntimeException) ex).getStatus().getCode())
                    .isEqualTo(Status.Code.UNAVAILABLE));
    assertThatThrownBy(() -> orgAdapter.hasUnpaidDebts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex ->
                assertThat(((StatusRuntimeException) ex).getStatus().getCode())
                    .isEqualTo(Status.Code.UNAVAILABLE));
  }
}
