package com.tickeasy.booking.grpc;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.GetOrderRequest;
import com.tickeasy.common.grpc.booking.GetOrderResponse;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsRequest;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsResponse;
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
 * Internal gRPC boundary called by Ticketing (booking_order.proto): owner of an order for the
 * ticket ownership check, and the paid orders of a buyer for "Vé của tôi". Read only.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BookingOrderGrpcService extends BookingOrderGrpc.BookingOrderImplBase {

  private final OrderRepository orderRepository;

  /** Returns the owner and state of one order; NOT_FOUND when it does not exist. */
  @Override
  public void getOrder(GetOrderRequest request, StreamObserver<GetOrderResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId(), "order_id");
          Order order =
              orderRepository
                  .findById(orderId)
                  .orElseThrow(
                      () ->
                          Status.NOT_FOUND.withDescription("Order not found").asRuntimeException());
          return GetOrderResponse.newBuilder()
              .setOrderId(order.getId().toString())
              .setBuyerAccountId(order.getBuyerAccountId().toString())
              .setStatus(order.getStatus().name())
              .setEventId(order.getEventId().toString())
              .setSessionId(order.getSessionId().toString())
              .build();
        });
  }

  /**
   * Returns every order of the buyer that has been paid at least once; tickets are issued only for
   * those, and they keep their tickets (possibly voided) after a later cancellation.
   */
  @Override
  public void listBuyerOrderIds(
      ListBuyerOrderIdsRequest request, StreamObserver<ListBuyerOrderIdsResponse> observer) {
    respond(
        observer,
        () -> {
          UUID buyerAccountId = parseUuid(request.getBuyerAccountId(), "buyer_account_id");
          List<Order> orders = orderRepository.findByBuyerAccountId(buyerAccountId);
          List<String> paidOrderIds =
              orders.stream()
                  .filter(order -> order.getPaidAt() != null)
                  .map(order -> order.getId().toString())
                  .toList();
          return ListBuyerOrderIdsResponse.newBuilder().addAllOrderIds(paidOrderIds).build();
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
      log.error("Booking order gRPC call failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal booking error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }
}
