package com.tickeasy.booking.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderRequest;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderResponse;
import com.tickeasy.common.grpc.ticketing.OrderTicket;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationResponse;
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

@Slf4j
@Component
public class TicketOrderAdapter extends BaseGrpcClient {

  public record IssuedTicket(UUID ticketId, UUID orderItemId, String status) {}

  public record PrepareCancellationResult(
      boolean accepted, String blockedReason, int lockedTicketCount) {}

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

  public PrepareCancellationResult prepareOrderCancellation(UUID orderId, UUID cancellationId) {
    PrepareOrderCancellationRequest request =
        PrepareOrderCancellationRequest.newBuilder()
            .setOrderId(orderId.toString())
            .setCancellationId(cancellationId.toString())
            .build();
    try {
      PrepareOrderCancellationResponse response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .prepareOrderCancellation(request));
      return new PrepareCancellationResult(
          response.getAccepted(), response.getBlockedReason(), response.getLockedTicketCount());
    } catch (StatusRuntimeException ex) {
      log.error(
          "Ticketing PrepareOrderCancellation failed for order {} cancellation {}",
          orderId,
          cancellationId,
          ex);
      throw new BusinessException(ErrorCode.BOOKING_TICKETING_UNAVAILABLE);
    }
  }

  public int revertOrderCancellation(UUID orderId, UUID cancellationId) {
    RevertOrderCancellationRequest request =
        RevertOrderCancellationRequest.newBuilder()
            .setOrderId(orderId.toString())
            .setCancellationId(cancellationId.toString())
            .build();
    try {
      RevertOrderCancellationResponse response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .revertOrderCancellation(request));
      return response.getRevertedTicketCount();
    } catch (StatusRuntimeException ex) {
      log.error(
          "Ticketing RevertOrderCancellation failed for order {} cancellation {}",
          orderId,
          cancellationId,
          ex);
      throw new BusinessException(ErrorCode.BOOKING_TICKETING_UNAVAILABLE);
    }
  }

  private static IssuedTicket toIssuedTicket(OrderTicket ticket) {
    return new IssuedTicket(
        UUID.fromString(ticket.getTicketId()),
        UUID.fromString(ticket.getOrderItemId()),
        ticket.getStatus());
  }
}
