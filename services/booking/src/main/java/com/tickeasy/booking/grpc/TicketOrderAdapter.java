package com.tickeasy.booking.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderRequest;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderResponse;
import com.tickeasy.common.grpc.ticketing.OrderTicket;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads the tickets issued for an order from Ticketing (ticket_order.proto). */
@Slf4j
@Component
public class TicketOrderAdapter extends BaseGrpcClient {

  /** One issued ticket and the order item it belongs to. */
  public record IssuedTicket(UUID ticketId, UUID orderItemId, String status) {}

  private final TicketOrderGrpc.TicketOrderBlockingStub stub;
  private final long deadlineMs;

  public TicketOrderAdapter(
      @Qualifier("ticketingChannel") Channel channel,
      @Value("${tickeasy.booking.ticketing.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Ticketing gRPC deadline must be positive");
    }
    this.stub = TicketOrderGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Tickets issued for the order, empty until Ticketing has handled {@code ORDER_PAID}.
   *
   * @throws StatusRuntimeException when Ticketing cannot answer; callers degrade to no tickets
   */
  public List<IssuedTicket> listTicketsByOrder(UUID orderId) {
    ListTicketsByOrderRequest request =
        ListTicketsByOrderRequest.newBuilder().setOrderId(orderId.toString()).build();
    ListTicketsByOrderResponse response =
        executeGrpc(
            () ->
                stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .listTicketsByOrder(request));
    return response.getTicketsList().stream().map(TicketOrderAdapter::toIssuedTicket).toList();
  }

  private static IssuedTicket toIssuedTicket(OrderTicket ticket) {
    return new IssuedTicket(
        UUID.fromString(ticket.getTicketId()),
        UUID.fromString(ticket.getOrderItemId()),
        ticket.getStatus());
  }
}
