package com.tickeasy.ticketing.grpc;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.GetOrderRequest;
import com.tickeasy.common.grpc.booking.GetOrderResponse;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsRequest;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsResponse;
import com.tickeasy.ticketing.exception.TicketException;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads order owners from Booking (booking_order.proto), the source of truth of ownership. */
@Slf4j
@Component
public class BookingOrderAdapter extends BaseGrpcClient {

  private final BookingOrderGrpc.BookingOrderBlockingStub stub;
  private final long deadlineMs;

  public BookingOrderAdapter(
      @Qualifier("bookingChannel") Channel channel,
      @Value("${tickeasy.ticketing.booking.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Booking gRPC deadline must be positive");
    }
    this.stub = BookingOrderGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Returns the buyer of the order, or empty when Booking does not know the order.
   *
   * @throws TicketException {@code TICKET_BOOKING_UNAVAILABLE} when Booking cannot answer
   */
  public Optional<UUID> findBuyerAccountId(UUID orderId) {
    GetOrderRequest request = GetOrderRequest.newBuilder().setOrderId(orderId.toString()).build();
    GetOrderResponse response;
    try {
      response =
          executeGrpc(
              () -> stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS).getOrder(request));
    } catch (StatusRuntimeException ex) {
      if (ex.getStatus().getCode() == Status.Code.NOT_FOUND) {
        return Optional.empty();
      }
      log.error("Booking GetOrder failed for order {}", orderId, ex);
      throw new TicketException(ErrorCode.TICKET_BOOKING_UNAVAILABLE);
    }
    return Optional.of(parseUuid(response.getBuyerAccountId()));
  }

  /**
   * Returns the orders of the buyer that can own tickets (paid at least once).
   *
   * @throws TicketException {@code TICKET_BOOKING_UNAVAILABLE} when Booking cannot answer
   */
  public List<UUID> listPaidOrderIds(UUID buyerAccountId) {
    ListBuyerOrderIdsRequest request =
        ListBuyerOrderIdsRequest.newBuilder().setBuyerAccountId(buyerAccountId.toString()).build();
    ListBuyerOrderIdsResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .listBuyerOrderIds(request));
    } catch (StatusRuntimeException ex) {
      log.error("Booking ListBuyerOrderIds failed for buyer {}", buyerAccountId, ex);
      throw new TicketException(ErrorCode.TICKET_BOOKING_UNAVAILABLE);
    }
    return response.getOrderIdsList().stream().map(this::parseUuid).toList();
  }

  private UUID parseUuid(String value) {
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      log.error("Booking returned a malformed identifier");
      throw new TicketException(ErrorCode.TICKET_BOOKING_UNAVAILABLE);
    }
  }
}
