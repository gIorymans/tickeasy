package com.tickeasy.booking.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.service.PaymentRefundSummaryPort;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class LocalBookingRefundSummaryAdapterTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  private OrderCancellationRepository orderCancellationRepository;
  private RefundBatchItemRepository refundBatchItemRepository;
  private LocalBookingRefundSummaryAdapter adapter;

  @BeforeEach
  void setUp() {
    orderCancellationRepository = mock(OrderCancellationRepository.class);
    refundBatchItemRepository = mock(RefundBatchItemRepository.class);
    adapter =
        new LocalBookingRefundSummaryAdapter(
            orderCancellationRepository, refundBatchItemRepository);
  }

  @Test
  void aggregatesSuccessfulPendingFeesAndHonorsExclusions() {
    UUID cancellationId = UUID.randomUUID();
    UUID cancelRefundId = UUID.randomUUID();
    OrderCancellation cancellation =
        OrderCancellation.builder()
            .id(cancellationId)
            .orderId(ORDER_ID)
            .status(OrderCancellation.Status.COMPLETED)
            .refundAmount(300_000L)
            .gatewayRefundFeeAmount(3_000L)
            .paymentRefundId(cancelRefundId)
            .build();

    UUID succeededItemId = UUID.randomUUID();
    UUID succeededRefundId = UUID.randomUUID();
    RefundBatchItem succeededItem =
        RefundBatchItem.builder()
            .id(succeededItemId)
            .orderId(ORDER_ID)
            .status(RefundBatchItem.Status.SUCCEEDED)
            .refundAmount(400_000L)
            .gatewayRefundFeeAmount(4_000L)
            .paymentRefundId(succeededRefundId)
            .build();

    UUID processingItemId = UUID.randomUUID();
    RefundBatchItem processingItem =
        RefundBatchItem.builder()
            .id(processingItemId)
            .orderId(ORDER_ID)
            .status(RefundBatchItem.Status.PROCESSING)
            .refundAmount(200_000L)
            .build();

    RefundBatchItem retryItem =
        RefundBatchItem.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(RefundBatchItem.Status.RETRY_SCHEDULED)
            .refundAmount(100_000L)
            .build();

    RefundBatchItem actionRequiredItem =
        RefundBatchItem.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(RefundBatchItem.Status.ACTION_REQUIRED)
            .refundAmount(50_000L)
            .build();

    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.of(cancellation));
    when(refundBatchItemRepository.findByOrderId(ORDER_ID))
        .thenReturn(List.of(succeededItem, processingItem, retryItem, actionRequiredItem));

    PaymentRefundSummaryPort.OrderRefundSummary full = adapter.getOrderRefundSummary(ORDER_ID);
    assertThat(full.successfulRefundedAmount()).isEqualTo(700_000L);
    assertThat(full.pendingRefundAmount()).isEqualTo(300_000L);
    assertThat(full.totalRefundGatewayFeeAmount()).isEqualTo(7_000L);
    assertThat(full.successfulRefundIds()).containsExactly(cancelRefundId, succeededRefundId);

    PaymentRefundSummaryPort.OrderRefundSummary excludeCancel =
        adapter.getOrderRefundSummary(ORDER_ID, processingItemId, cancellationId);
    assertThat(excludeCancel.successfulRefundedAmount()).isEqualTo(400_000L);
    assertThat(excludeCancel.pendingRefundAmount()).isEqualTo(100_000L);
    assertThat(excludeCancel.totalRefundGatewayFeeAmount()).isEqualTo(4_000L);
    assertThat(excludeCancel.successfulRefundIds()).containsExactly(succeededRefundId);
  }

  @Test
  void countsPendingBuyerCancellationAndIgnoresFailedOrSuperseded() {
    OrderCancellation pending =
        OrderCancellation.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(OrderCancellation.Status.PROCESSING)
            .refundAmount(500_000L)
            .build();
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.of(pending));
    when(refundBatchItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of());

    PaymentRefundSummaryPort.OrderRefundSummary summary =
        adapter.getOrderRefundSummary(ORDER_ID, null, null);
    assertThat(summary.successfulRefundedAmount()).isZero();
    assertThat(summary.pendingRefundAmount()).isEqualTo(500_000L);

    pending.setStatus(OrderCancellation.Status.SUPERSEDED);
    PaymentRefundSummaryPort.OrderRefundSummary afterSuperseded =
        adapter.getOrderRefundSummary(ORDER_ID);
    assertThat(afterSuperseded.successfulRefundedAmount()).isZero();
    assertThat(afterSuperseded.pendingRefundAmount()).isZero();
  }
}
