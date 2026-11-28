package com.tickeasy.catalog.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.GetSessionRefundImpactRequest;
import com.tickeasy.common.grpc.booking.GetSessionRefundImpactResponse;
import com.tickeasy.common.grpc.booking.SessionRefundImpact;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads sales figures of paid orders per session from Booking (booking_order.proto). */
@Component
@Slf4j
public class BookingRefundImpactAdapter extends BaseGrpcClient {

  /** Paid orders of one session; amounts in the smallest currency unit. */
  public record SessionSales(
      long orderCount,
      long ticketCount,
      long paidAmount,
      long refundedAmount,
      long platformFeeAmount) {

    public static final SessionSales EMPTY = new SessionSales(0, 0, 0, 0, 0);
  }

  private final BookingOrderGrpc.BookingOrderBlockingStub stub;
  private final long deadlineMs;

  public BookingRefundImpactAdapter(
      @Qualifier("bookingChannel") Channel channel,
      @Value("${tickeasy.catalog.booking.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Booking gRPC deadline must be positive");
    }
    this.stub = BookingOrderGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Sales by session id; sessions without paid orders are absent from the map.
   *
   * @throws BusinessException {@code CATALOG_BOOKING_UNAVAILABLE} when Booking cannot answer
   */
  public Map<String, SessionSales> findSessionSales(UUID eventId, Collection<String> sessionIds) {
    GetSessionRefundImpactRequest request =
        GetSessionRefundImpactRequest.newBuilder()
            .setEventId(eventId.toString())
            .addAllSessionIds(sessionIds)
            .build();
    GetSessionRefundImpactResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .getSessionRefundImpact(request));
    } catch (StatusRuntimeException | BusinessException exception) {
      log.error("Booking refund impact RPC failed for event {}", eventId, exception);
      throw new BusinessException(ErrorCode.CATALOG_BOOKING_UNAVAILABLE);
    }
    Map<String, SessionSales> sales = new HashMap<>();
    for (SessionRefundImpact session : response.getSessionsList()) {
      sales.put(
          session.getSessionId(),
          new SessionSales(
              session.getOrderCount(),
              session.getTicketCount(),
              session.getPaidAmount(),
              session.getRefundedAmount(),
              session.getPlatformFeeAmount()));
    }
    return sales;
  }
}
