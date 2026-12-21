package com.tickeasy.notification.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.GetOrderRequest;
import com.tickeasy.common.grpc.booking.GetOrderResponse;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads the owner and status of an order from Booking, the source of truth of ownership. */
@Slf4j
@Component
public class BookingOrderAdapter extends BaseGrpcClient {

  private final BookingOrderGrpc.BookingOrderBlockingStub stub;
  private final long deadlineMs;

  public BookingOrderAdapter(
      @Qualifier("bookingChannel") Channel channel,
      @Value("${tickeasy.notification.booking.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Booking gRPC deadline must be positive");
    }
    this.stub = BookingOrderGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Returns the order, or empty when Booking does not know it.
   *
   * @throws BusinessException {@code NOTIFICATION_BOOKING_UNAVAILABLE} when Booking cannot answer
   */
  public Optional<OrderInfo> findOrder(UUID orderId) {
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
      throw new BusinessException(ErrorCode.NOTIFICATION_BOOKING_UNAVAILABLE);
    }
    try {
      return Optional.of(
          new OrderInfo(
              UUID.fromString(response.getBuyerAccountId()),
              response.getStatus(),
              response.getContactName(),
              response.getContactEmail()));
    } catch (IllegalArgumentException ex) {
      log.error("Booking returned a malformed buyer identifier for order {}", orderId);
      throw new BusinessException(ErrorCode.NOTIFICATION_BOOKING_UNAVAILABLE);
    }
  }

  /**
   * Buyer, status ({@code DRAFT, PENDING_PAYMENT, PAID, CANCELLATION_PENDING, CANCELLED}) and
   * checkout contact, blank when unknown.
   */
  public record OrderInfo(
      UUID buyerAccountId, String status, String contactName, String contactEmail) {}
}
