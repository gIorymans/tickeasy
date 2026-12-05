package com.tickeasy.ticketing.grpc;

import com.tickeasy.common.grpc.ticketing.CountValidTicketsRequest;
import com.tickeasy.common.grpc.ticketing.CountValidTicketsResponse;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderRequest;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderResponse;
import com.tickeasy.common.grpc.ticketing.OrderTicket;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketCancellationService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class TicketOrderGrpcService extends TicketOrderGrpc.TicketOrderImplBase {

  private final TicketRepository ticketRepository;
  private final TicketCancellationService ticketCancellationService;

  @Override
  public void listTicketsByOrder(
      ListTicketsByOrderRequest request, StreamObserver<ListTicketsByOrderResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId(), "order_id");
          List<Ticket> tickets = ticketRepository.findByOrderId(orderId);
          ListTicketsByOrderResponse.Builder response = ListTicketsByOrderResponse.newBuilder();
          for (Ticket ticket : tickets) {
            OrderTicket orderTicket =
                OrderTicket.newBuilder()
                    .setTicketId(ticket.getId().toString())
                    .setOrderItemId(ticket.getOrderItemId().toString())
                    .setStatus(ticket.getStatus().name())
                    .build();
            response.addTickets(orderTicket);
          }
          return response.build();
        });
  }

  @Override
  public void countValidTickets(
      CountValidTicketsRequest request, StreamObserver<CountValidTicketsResponse> observer) {
    respond(
        observer,
        () -> {
          List<UUID> orderIds =
              request.getOrderIdsList().stream().map(id -> parseUuid(id, "order_ids")).toList();
          long count =
              orderIds.isEmpty()
                  ? 0
                  : ticketRepository.countByOrderIdInAndStatus(orderIds, Ticket.Status.VALID);
          return CountValidTicketsResponse.newBuilder().setTicketCount(count).build();
        });
  }

  @Override
  public void prepareOrderCancellation(
      PrepareOrderCancellationRequest request,
      StreamObserver<PrepareOrderCancellationResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId(), "order_id");
          UUID cancellationId = parseUuid(request.getCancellationId(), "cancellation_id");
          TicketCancellationService.PrepareCancellationResult result =
              ticketCancellationService.prepareOrderCancellation(orderId, cancellationId);
          return PrepareOrderCancellationResponse.newBuilder()
              .setAccepted(result.accepted())
              .setBlockedReason(result.blockedReason() == null ? "" : result.blockedReason())
              .setLockedTicketCount(result.lockedTicketCount())
              .build();
        });
  }

  @Override
  public void revertOrderCancellation(
      RevertOrderCancellationRequest request,
      StreamObserver<RevertOrderCancellationResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId(), "order_id");
          UUID cancellationId = parseUuid(request.getCancellationId(), "cancellation_id");
          int revertedCount =
              ticketCancellationService.revertOrderCancellation(orderId, cancellationId);
          return RevertOrderCancellationResponse.newBuilder()
              .setRevertedTicketCount(revertedCount)
              .build();
        });
  }

  private static UUID parseUuid(String value, String field) {
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return uuid;
    } catch (IllegalArgumentException ex) {
      throw Status.INVALID_ARGUMENT
          .withDescription(field + " must be a canonical UUID")
          .asRuntimeException();
    }
  }

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Ticket order gRPC call failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal ticketing error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }
}
