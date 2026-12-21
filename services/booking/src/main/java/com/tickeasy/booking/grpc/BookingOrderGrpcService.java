package com.tickeasy.booking.grpc;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.RefundBatchRepository;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityRequest;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityResponse;
import com.tickeasy.common.grpc.booking.GetOrderRequest;
import com.tickeasy.common.grpc.booking.GetOrderResponse;
import com.tickeasy.common.grpc.booking.GetSessionRefundImpactRequest;
import com.tickeasy.common.grpc.booking.GetSessionRefundImpactResponse;
import com.tickeasy.common.grpc.booking.HasPendingRefundsRequest;
import com.tickeasy.common.grpc.booking.HasPendingRefundsResponse;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsRequest;
import com.tickeasy.common.grpc.booking.ListBuyerOrderIdsResponse;
import com.tickeasy.common.grpc.booking.SessionRefundImpact;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Internal gRPC boundary (booking_order.proto): owner of an order for the ticket ownership check
 * and the paid orders of a buyer for Ticketing, sales figures per session for Catalog refund
 * estimates, and settlement eligibility checks for Analytics. Read only.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BookingOrderGrpcService extends BookingOrderGrpc.BookingOrderImplBase {

  private static final List<OrderCancellation.Status> PENDING_CANCELLATION_STATUSES =
      List.of(
          OrderCancellation.Status.PENDING,
          OrderCancellation.Status.PROCESSING,
          OrderCancellation.Status.FAILED);

  private final OrderRepository orderRepository;
  private final OrderCancellationRepository orderCancellationRepository;
  private final RefundBatchRepository refundBatchRepository;
  private final RefundBatchItemRepository refundBatchItemRepository;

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
              .setContactName(Objects.requireNonNullElse(order.getContactName(), ""))
              .setContactEmail(Objects.requireNonNullElse(order.getContactEmail(), ""))
              .build();
        });
  }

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

  @Override
  public void checkEventSettlementEligibility(
      CheckEventSettlementEligibilityRequest request,
      StreamObserver<CheckEventSettlementEligibilityResponse> observer) {
    respond(
        observer,
        () -> {
          UUID eventId = parseUuid(request.getEventId(), "event_id");
          long pendingCancellationCount =
              orderCancellationRepository.countByEventIdAndStatusIn(
                  eventId, PENDING_CANCELLATION_STATUSES);
          long pendingRefundBatchCount =
              refundBatchRepository.countByEventIdAndStatusNot(
                  eventId, RefundBatch.Status.COMPLETED);
          boolean hasPendingCancellations = pendingCancellationCount > 0L;
          boolean hasPendingRefundBatches = pendingRefundBatchCount > 0L;
          return CheckEventSettlementEligibilityResponse.newBuilder()
              .setEligible(!hasPendingCancellations && !hasPendingRefundBatches)
              .setHasPendingCancellations(hasPendingCancellations)
              .setHasPendingRefundBatches(hasPendingRefundBatches)
              .setPendingCancellationCount(toBoundedInt(pendingCancellationCount))
              .setPendingRefundBatchCount(toBoundedInt(pendingRefundBatchCount))
              .build();
        });
  }

  /** Sums the paid orders of the requested sessions; sessions without orders are omitted. */
  @Override
  public void getSessionRefundImpact(
      GetSessionRefundImpactRequest request,
      StreamObserver<GetSessionRefundImpactResponse> observer) {
    respond(
        observer,
        () -> {
          UUID eventId = parseUuid(request.getEventId(), "event_id");
          if (request.getSessionIdsCount() == 0) {
            throw Status.INVALID_ARGUMENT
                .withDescription("session_ids must not be empty")
                .asRuntimeException();
          }
          List<UUID> sessionIds = new ArrayList<>();
          for (String sessionId : request.getSessionIdsList()) {
            sessionIds.add(parseUuid(sessionId, "session_ids"));
          }
          GetSessionRefundImpactResponse.Builder response =
              GetSessionRefundImpactResponse.newBuilder();
          for (OrderRepository.SessionRefundImpactView view :
              orderRepository.sumRefundImpactBySession(eventId, sessionIds)) {
            response.addSessions(
                SessionRefundImpact.newBuilder()
                    .setSessionId(view.getSessionId().toString())
                    .setOrderCount(view.getOrderCount())
                    .setTicketCount(view.getTicketCount())
                    .setPaidAmount(view.getPaidAmount())
                    .setRefundedAmount(view.getRefundedAmount())
                    .setPlatformFeeAmount(view.getPlatformFeeAmount()));
          }
          return response.build();
        });
  }

  @Override
  public void hasPendingRefunds(
      HasPendingRefundsRequest request, StreamObserver<HasPendingRefundsResponse> observer) {
    respond(
        observer,
        () -> {
          UUID buyerAccountId = parseUuid(request.getBuyerAccountId(), "buyer_account_id");
          boolean hasPendingCancellations =
              orderCancellationRepository.existsByBuyerAccountIdAndStatusIn(
                  buyerAccountId, PENDING_CANCELLATION_STATUSES);
          boolean hasPendingRefundItems =
              refundBatchItemRepository.existsByBuyerAccountIdAndStatusNot(
                  buyerAccountId, RefundBatchItem.Status.SUCCEEDED);
          return HasPendingRefundsResponse.newBuilder()
              .setHasPendingRefunds(hasPendingCancellations || hasPendingRefundItems)
              .build();
        });
  }

  private static int toBoundedInt(long value) {
    if (value <= 0L) {
      return 0;
    }
    return value >= Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) value;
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
