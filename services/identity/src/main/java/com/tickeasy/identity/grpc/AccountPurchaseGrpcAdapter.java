package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsRequest;
import com.tickeasy.common.grpc.ticketing.CountValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import io.grpc.Channel;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Paid orders (Booking) and valid tickets (Ticketing) of one account, for the admin record. */
@Slf4j
@Component
public class AccountPurchaseGrpcAdapter extends BaseGrpcClient {

  /** Either figure is null when the service owning it could not answer. */
  public record Purchases(Long orderCount, Long validTicketCount) {}

  private final BookingOrderGrpc.BookingOrderBlockingStub booking;
  private final TicketOrderGrpc.TicketOrderBlockingStub ticketing;
  private final long deadlineMs;

  public AccountPurchaseGrpcAdapter(
      @Qualifier("bookingChannel") Channel bookingChannel,
      @Qualifier("ticketingChannel") Channel ticketingChannel,
      @Value("${tickeasy.identity.purchases.grpc-deadline-ms:3000}") long deadlineMs) {
    this.booking = BookingOrderGrpc.newBlockingStub(bookingChannel);
    this.ticketing = TicketOrderGrpc.newBlockingStub(ticketingChannel);
    this.deadlineMs = deadlineMs;
  }

  /** Never fails: the account record is still readable while Booking or Ticketing is down. */
  public Purchases findPurchases(UUID accountId) {
    List<String> orderIds;
    try {
      ListBuyerOrderIdsRequest request =
          ListBuyerOrderIdsRequest.newBuilder().setBuyerAccountId(accountId.toString()).build();
      orderIds =
          executeGrpc(
                  () ->
                      booking
                          .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                          .listBuyerOrderIds(request))
              .getOrderIdsList();
    } catch (RuntimeException exception) {
      log.warn("Booking could not list the orders of account {}", accountId, exception);
      return new Purchases(null, null);
    }
    if (orderIds.isEmpty()) {
      return new Purchases(0L, 0L);
    }
    try {
      CountValidTicketsRequest request =
          CountValidTicketsRequest.newBuilder().addAllOrderIds(orderIds).build();
      long tickets =
          executeGrpc(
                  () ->
                      ticketing
                          .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                          .countValidTickets(request))
              .getTicketCount();
      return new Purchases((long) orderIds.size(), tickets);
    } catch (RuntimeException exception) {
      log.warn("Ticketing could not count the tickets of account {}", accountId, exception);
      return new Purchases((long) orderIds.size(), null);
    }
  }
}
