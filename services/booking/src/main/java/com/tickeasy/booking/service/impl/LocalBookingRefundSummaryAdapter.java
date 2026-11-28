package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.service.PaymentRefundSummaryPort;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class LocalBookingRefundSummaryAdapter implements PaymentRefundSummaryPort {

  private final OrderCancellationRepository orderCancellationRepository;
  private final RefundBatchItemRepository refundBatchItemRepository;

  @Override
  public OrderRefundSummary getOrderRefundSummary(
      UUID orderId, UUID excludeBatchItemId, UUID excludeCancellationId) {
    long successful = 0L;
    long pending = 0L;
    long totalRefundGatewayFee = 0L;
    List<UUID> refundIds = new ArrayList<>();

    Optional<OrderCancellation> cancellationOpt =
        orderCancellationRepository.findByOrderId(orderId);
    if (cancellationOpt.isPresent()) {
      OrderCancellation cancellation = cancellationOpt.get();
      boolean excluded =
          excludeCancellationId != null && excludeCancellationId.equals(cancellation.getId());
      if (!excluded) {
        if (cancellation.getStatus() == OrderCancellation.Status.COMPLETED
            && cancellation.getRefundAmount() > 0L) {
          successful += cancellation.getRefundAmount();
          totalRefundGatewayFee += cancellation.getGatewayRefundFeeAmount();
          if (cancellation.getPaymentRefundId() != null) {
            refundIds.add(cancellation.getPaymentRefundId());
          }
        } else if ((cancellation.getStatus() == OrderCancellation.Status.PENDING
                || cancellation.getStatus() == OrderCancellation.Status.PROCESSING)
            && cancellation.getRefundAmount() > 0L) {
          pending += cancellation.getRefundAmount();
        }
      }
    }

    List<RefundBatchItem> batchItems = refundBatchItemRepository.findByOrderId(orderId);
    for (RefundBatchItem item : batchItems) {
      if (excludeBatchItemId != null && excludeBatchItemId.equals(item.getId())) {
        continue;
      }
      if (item.getStatus() == RefundBatchItem.Status.SUCCEEDED && item.getRefundAmount() > 0L) {
        successful += item.getRefundAmount();
        totalRefundGatewayFee += item.getGatewayRefundFeeAmount();
        if (item.getPaymentRefundId() != null) {
          refundIds.add(item.getPaymentRefundId());
        }
      } else if ((item.getStatus() == RefundBatchItem.Status.PROCESSING
              || item.getStatus() == RefundBatchItem.Status.WAITING_PROVIDER_CONFIRMATION
              || item.getStatus() == RefundBatchItem.Status.RETRY_SCHEDULED)
          && item.getRefundAmount() > 0L) {
        pending += item.getRefundAmount();
      }
    }

    return new OrderRefundSummary(
        successful, pending, List.copyOf(refundIds), totalRefundGatewayFee);
  }
}
