package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.HasPendingRefundsRequest;
import com.tickeasy.common.grpc.ticketing.HasUpcomingValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import io.grpc.Channel;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Adapter for checking cross-service constraints on accounts via gRPC before account deletion. */
@Component
public class AccountConstraintGrpcAdapter extends BaseGrpcClient {

  private final TicketOrderGrpc.TicketOrderBlockingStub ticketing;
  private final BookingOrderGrpc.BookingOrderBlockingStub booking;
  private final long deadlineMs;

  protected AccountConstraintGrpcAdapter() {
    this.ticketing = null;
    this.booking = null;
    this.deadlineMs = 0L;
  }

  @Autowired
  public AccountConstraintGrpcAdapter(
      @Qualifier("ticketingChannel") Channel ticketingChannel,
      @Qualifier("bookingChannel") Channel bookingChannel,
      @Value("${tickeasy.identity.account-constraints.grpc-deadline-ms:3000}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Account constraint gRPC deadline must be positive");
    }
    this.ticketing = TicketOrderGrpc.newBlockingStub(ticketingChannel);
    this.booking = BookingOrderGrpc.newBlockingStub(bookingChannel);
    this.deadlineMs = deadlineMs;
  }

  public boolean hasUpcomingValidTickets(UUID accountId) {
    HasUpcomingValidTicketsRequest request =
        HasUpcomingValidTicketsRequest.newBuilder().setBuyerAccountId(accountId.toString()).build();
    return executeGrpc(
            () ->
                ticketing
                    .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .hasUpcomingValidTickets(request))
        .getHasUpcomingValidTickets();
  }

  public boolean hasPendingRefunds(UUID accountId) {
    HasPendingRefundsRequest request =
        HasPendingRefundsRequest.newBuilder().setBuyerAccountId(accountId.toString()).build();
    return executeGrpc(
            () ->
                booking
                    .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .hasPendingRefunds(request))
        .getHasPendingRefunds();
  }
}
