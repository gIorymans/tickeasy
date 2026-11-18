package com.tickeasy.ticketing.grpc;

import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderRequest;
import com.tickeasy.common.grpc.ticketing.ListTicketsByOrderResponse;
import com.tickeasy.common.grpc.ticketing.OrderTicket;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Internal gRPC boundary called by Booking (ticket_order.proto): the tickets issued for an order,
 * so the order detail can show the ticket of each item. Read only.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketOrderGrpcService extends TicketOrderGrpc.TicketOrderImplBase {

  private final TicketRepository ticketRepository;

  /** Empty until the tickets of the order are issued; ownership is checked by Booking. */
  @Override
  public void listTicketsByOrder(
      ListTicketsByOrderRequest request, StreamObserver<ListTicketsByOrderResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId());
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

  private static UUID parseUuid(String value) {
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return uuid;
    } catch (IllegalArgumentException ex) {
      throw Status.INVALID_ARGUMENT
          .withDescription("order_id must be a canonical UUID")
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
