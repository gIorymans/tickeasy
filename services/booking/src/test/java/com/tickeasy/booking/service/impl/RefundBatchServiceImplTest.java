package com.tickeasy.booking.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.model.dto.catalog.OrganizerRefundApprovedPayload;
import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.booking.model.dto.event.OrganizerOrderRefundCompletedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchActionRequiredPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchCompletedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchPreparedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchProcessingStartedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchRetryStartedPayload;
import com.tickeasy.booking.model.dto.payment.RefundFailedPayload;
import com.tickeasy.booking.model.dto.payment.RefundRetryScheduledPayload;
import com.tickeasy.booking.model.dto.payment.RefundStatusUnknownPayload;
import com.tickeasy.booking.model.dto.payment.RefundSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundSupersededPayload;
import com.tickeasy.booking.model.dto.refund.RefundBatchItemResponse;
import com.tickeasy.booking.model.dto.refund.RefundBatchProgressResponse;
import com.tickeasy.booking.model.dto.settlement.RefundFundingAvailablePayload;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.EventWaitingRoomRedisRepository;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.RefundBatchRepository;
import com.tickeasy.booking.service.PaymentRefundPort;
import com.tickeasy.booking.service.PaymentRefundSummaryPort;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mockito;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

class RefundBatchServiceImplTest {

  private static final UUID REQUEST_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID BATCH_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID EVENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORG_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID SESSION_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID ORDER_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID ITEM_ID = UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final UUID ADMIN_ID = UUID.fromString("88888888-8888-4888-8888-888888888888");
  private static final Instant NOW = Instant.parse("2026-12-01T12:00:00Z");

  private OrderRepository orderRepository;
  private OrderItemRepository orderItemRepository;
  private OrderCancellationRepository orderCancellationRepository;
  private RefundBatchRepository refundBatchRepository;
  private RefundBatchItemRepository refundBatchItemRepository;
  private OrderEventProducer orderEventProducer;
  private PaymentRefundPort paymentRefundPort;
  private PaymentRefundSummaryPort paymentRefundSummaryPort;
  private EventWaitingRoomRedisRepository waitingRoomRepository;
  private RefundBatchServiceImpl service;

  @BeforeEach
  void setUp() {
    orderRepository = mock(OrderRepository.class);
    orderItemRepository = mock(OrderItemRepository.class);
    orderCancellationRepository = mock(OrderCancellationRepository.class);
    refundBatchRepository = mock(RefundBatchRepository.class);
    refundBatchItemRepository = mock(RefundBatchItemRepository.class);
    orderEventProducer = mock(OrderEventProducer.class);
    paymentRefundPort = mock(PaymentRefundPort.class);
    paymentRefundSummaryPort = mock(PaymentRefundSummaryPort.class);
    waitingRoomRepository = mock(EventWaitingRoomRedisRepository.class);
    RefundProperties properties = new RefundProperties();
    properties.setPreparePageSize(1);

    service =
        new RefundBatchServiceImpl(
            orderRepository,
            orderItemRepository,
            orderCancellationRepository,
            refundBatchRepository,
            refundBatchItemRepository,
            orderEventProducer,
            paymentRefundPort,
            paymentRefundSummaryPort,
            waitingRoomRepository,
            properties,
            Clock.fixed(NOW, ZoneOffset.UTC));
  }

  @Test
  void prepareBatchPaginatesOrdersAndComputesAdditionalAmount() {
    UUID order2Id = UUID.randomUUID();
    Order order1 = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLED);
    Order order2 = paidOrder(order2Id, 500_000L, Order.Status.PAID);

    when(refundBatchRepository.findByRefundRequestId(REQUEST_ID)).thenReturn(Optional.empty());
    when(refundBatchRepository.saveAndFlush(any(RefundBatch.class)))
        .thenAnswer(
            inv -> {
              RefundBatch b = inv.getArgument(0);
              b.setId(BATCH_ID);
              return b;
            });
    when(orderRepository.findPaidByEventIdAndSessionIdIn(
            EVENT_ID, List.of(SESSION_ID), PageRequest.of(0, 1)))
        .thenReturn(new PageImpl<>(List.of(order1), PageRequest.of(0, 1), 2));
    when(orderRepository.findPaidByEventIdAndSessionIdIn(
            EVENT_ID, List.of(SESSION_ID), PageRequest.of(1, 1)))
        .thenReturn(new PageImpl<>(List.of(order2), PageRequest.of(1, 1), 2));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID))
        .thenReturn(
            new PaymentRefundSummaryPort.OrderRefundSummary(700_000L, 0L, List.of(), 7_000L));
    when(paymentRefundSummaryPort.getOrderRefundSummary(order2Id))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 0L, List.of(), 0L));

    OrganizerRefundApprovedPayload payload =
        new OrganizerRefundApprovedPayload(
            REQUEST_ID.toString(),
            EVENT_ID.toString(),
            ORG_ID.toString(),
            List.of(SESSION_ID.toString()),
            "SESSION_CANCELLED",
            "finance-v1",
            ADMIN_ID.toString(),
            NOW);

    service.prepareBatch(payload, "corr-1", "cause-1");

    ArgumentCaptor<RefundBatchPreparedPayload> preparedCaptor =
        ArgumentCaptor.forClass(RefundBatchPreparedPayload.class);
    verify(orderEventProducer).publishRefundBatchPrepared(preparedCaptor.capture(), any(), any());
    assertThat(preparedCaptor.getValue().totalItems()).isEqualTo(2);
    assertThat(preparedCaptor.getValue().totalTargetRefundAmount()).isEqualTo(1_500_000L);
    assertThat(preparedCaptor.getValue().totalAdditionalRefundAmount()).isEqualTo(800_000L);
    verify(waitingRoomRepository).markCancelled(List.of(SESSION_ID.toString()));
  }

  @Test
  void handleFundingAvailableStartsBatchAndCompletesImmediatelyWhenEmpty() {
    RefundBatch emptyBatch =
        RefundBatch.builder()
            .id(BATCH_ID)
            .refundRequestId(REQUEST_ID)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .sessionIds(new UUID[] {SESSION_ID})
            .reasonType("SESSION_CANCELLED")
            .feeConfigVersion("finance-v1")
            .status(RefundBatch.Status.AWAITING_FUNDING)
            .totalItems(0)
            .totalTargetRefundAmount(0L)
            .totalAdditionalRefundAmount(0L)
            .build();
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(emptyBatch));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of());

    service.handleFundingAvailable(
        new RefundFundingAvailablePayload(
            BATCH_ID.toString(),
            REQUEST_ID.toString(),
            EVENT_ID.toString(),
            ORG_ID.toString(),
            null,
            NOW),
        "corr-1",
        "cause-1");

    assertThat(emptyBatch.getStatus()).isEqualTo(RefundBatch.Status.COMPLETED);
    verify(orderEventProducer)
        .publishRefundBatchProcessingStarted(
            any(RefundBatchProcessingStartedPayload.class), any(), any());
    verify(orderEventProducer)
        .publishRefundBatchCompleted(any(RefundBatchCompletedPayload.class), any(), any());
  }

  @Test
  void processPendingItemHandlesWaitingExistingRefundAlreadyCoveredAndCompensation() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.PAID);
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "ORGANIZER_COMPENSATION");
    RefundBatchItem item =
        item(RefundBatchItem.Status.PENDING, "ORGANIZER_COMPENSATION", 1_000_000L, 0L, 1_000_000L);

    when(refundBatchItemRepository.findById(ITEM_ID)).thenReturn(Optional.of(item));
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID))
        .thenReturn(
            Optional.of(
                OrderCancellation.builder()
                    .id(UUID.randomUUID())
                    .orderId(ORDER_ID)
                    .status(OrderCancellation.Status.PROCESSING)
                    .build()));
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByIdForUpdate(ITEM_ID)).thenReturn(Optional.of(item));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 700_000L, List.of(), 0L));

    service.processPendingItem(ITEM_ID);
    assertThat(item.getStatus()).isEqualTo(RefundBatchItem.Status.WAITING_EXISTING_REFUND);
    verify(paymentRefundPort, never()).requestRefund(any(), any(), any());

    item.setStatus(RefundBatchItem.Status.PENDING);
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(Optional.empty());
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 0L, List.of(), 0L));

    service.processPendingItem(ITEM_ID);
    assertThat(item.getStatus()).isEqualTo(RefundBatchItem.Status.PROCESSING);
    assertThat(order.getStatus()).isEqualTo(Order.Status.PAID);
    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.PENDING);

    ArgumentCaptor<OrderRefundRequestedPayload> reqCaptor =
        ArgumentCaptor.forClass(OrderRefundRequestedPayload.class);
    verify(paymentRefundPort).requestRefund(reqCaptor.capture(), any(), any());
    assertThat(reqCaptor.getValue().idempotencyKey()).isEqualTo(REQUEST_ID + ":" + ORDER_ID);
    assertThat(reqCaptor.getValue().reasonType()).isEqualTo("ORGANIZER_COMPENSATION");
  }

  @Test
  void refundSucceededWakesWaitingItemAndEmitsTotalFeesOnCompletion() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    order.setGatewayPaymentFeeAmount(20_000L);
    OrderCancellation buyerCancel =
        OrderCancellation.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(OrderCancellation.Status.PROCESSING)
            .refundAmount(700_000L)
            .retainedAmount(300_000L)
            .build();
    RefundBatchItem waitingItem =
        item(
            RefundBatchItem.Status.WAITING_EXISTING_REFUND,
            "SESSION_CANCELLED",
            1_000_000L,
            0L,
            1_000_000L);

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID))
        .thenReturn(Optional.of(buyerCancel));
    when(orderItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of(orderItem()));
    UUID buyerRefundId = UUID.randomUUID();
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID))
        .thenReturn(
            new PaymentRefundSummaryPort.OrderRefundSummary(
                700_000L, 0L, List.of(buyerRefundId), 7_000L));
    when(refundBatchItemRepository.findByOrderIdAndStatus(
            ORDER_ID, RefundBatchItem.Status.WAITING_EXISTING_REFUND))
        .thenReturn(List.of(waitingItem));

    EventEnvelope env1 = envelope(UUID.randomUUID(), "REFUND_SUCCEEDED");
    service.handleRefundSucceeded(
        new RefundSucceededPayload(
            buyerRefundId.toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            ORG_ID.toString(),
            SESSION_ID.toString(),
            buyerCancel.getId().toString(),
            null,
            null,
            "BUYER_CANCELLATION",
            "BUYER_CANCELLED",
            "MOMO",
            "momo-1",
            700_000L,
            7_000L,
            "finance-v1",
            "VND",
            NOW),
        env1);

    assertThat(waitingItem.getStatus()).isEqualTo(RefundBatchItem.Status.PENDING);
    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.PARTIALLY_REFUNDED);

    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "SESSION_CANCELLED");
    RefundBatchItem orgItem =
        item(
            RefundBatchItem.Status.PROCESSING, "SESSION_CANCELLED", 1_000_000L, 700_000L, 300_000L);
    UUID orgRefundId = UUID.randomUUID();
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(orgItem));
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(
            new PaymentRefundSummaryPort.OrderRefundSummary(
                700_000L, 0L, List.of(buyerRefundId), 7_000L));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(orgItem));

    EventEnvelope env2 = envelope(UUID.randomUUID(), "REFUND_SUCCEEDED");
    service.handleRefundSucceeded(
        new RefundSucceededPayload(
            orgRefundId.toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            ORG_ID.toString(),
            SESSION_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            "SESSION_CANCELLED",
            "MOMO",
            "momo-2",
            300_000L,
            3_000L,
            "finance-v1",
            "VND",
            NOW),
        env2);

    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.FULLY_REFUNDED);
    assertThat(batch.getStatus()).isEqualTo(RefundBatch.Status.COMPLETED);

    ArgumentCaptor<OrganizerOrderRefundCompletedPayload> completedCaptor =
        ArgumentCaptor.forClass(OrganizerOrderRefundCompletedPayload.class);
    verify(orderEventProducer)
        .publishOrganizerOrderRefundCompleted(completedCaptor.capture(), any(), any());
    assertThat(completedCaptor.getValue().gatewayPaymentFeeAmount()).isEqualTo(20_000L);
    assertThat(completedCaptor.getValue().gatewayRefundFeeTotalAmount()).isEqualTo(10_000L);
    assertThat(completedCaptor.getValue().refundIds()).containsExactly(buyerRefundId, orgRefundId);
  }

  @Test
  void refundFailedAndRetryAndGetProgressPreserveKeyAndAll11Counters() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "SESSION_CANCELLED");
    RefundBatchItem failedItem =
        item(RefundBatchItem.Status.PROCESSING, "SESSION_CANCELLED", 1_000_000L, 0L, 1_000_000L);
    String originalKey = failedItem.getIdempotencyKey();

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(failedItem));
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(failedItem));

    service.handleRefundFailed(
        new RefundFailedPayload(
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            "SESSION_CANCELLED",
            5,
            "PROVIDER_REJECTED",
            "Insufficient balance",
            NOW),
        envelope(UUID.randomUUID(), "REFUND_FAILED"));

    assertThat(failedItem.getStatus()).isEqualTo(RefundBatchItem.Status.ACTION_REQUIRED);
    assertThat(batch.getStatus()).isEqualTo(RefundBatch.Status.ACTION_REQUIRED);
    verify(orderEventProducer)
        .publishRefundBatchActionRequired(
            any(RefundBatchActionRequiredPayload.class), any(), any());

    when(refundBatchRepository.findById(BATCH_ID)).thenReturn(Optional.of(batch));
    RefundBatchProgressResponse progress = service.getRefundBatch(BATCH_ID);
    assertThat(progress.actionRequiredItems()).isEqualTo(1);
    assertThat(progress.pendingItems()).isZero();
    assertThat(progress.succeededItems()).isZero();
    assertThat(progress.succeededTargetRefundAmount()).isZero();

    when(refundBatchItemRepository.findByIdAndRefundBatchIdForUpdate(ITEM_ID, BATCH_ID))
        .thenReturn(Optional.of(failedItem));
    RefundBatchItemResponse retried = service.retryActionRequiredItem(BATCH_ID, ITEM_ID, ADMIN_ID);
    assertThat(retried.status()).isEqualTo(RefundBatchItem.Status.PENDING);
    assertThat(retried.manualRetryCount()).isEqualTo(1);
    assertThat(retried.idempotencyKey()).isEqualTo(originalKey);
    assertThat(batch.getStatus()).isEqualTo(RefundBatch.Status.PROCESSING);
    verify(orderEventProducer)
        .publishRefundBatchRetryStarted(any(RefundBatchRetryStartedPayload.class), any(), any());

    assertThatThrownBy(() -> service.retryActionRequiredItem(BATCH_ID, ITEM_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_REFUND_ITEM_NOT_RETRYABLE);
  }

  @Test
  void getRefundBatchByRefundRequestIdReturnsProgressAndRejectsUnknownRequest() {
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "SESSION_CANCELLED");
    RefundBatchItem pendingItem =
        item(RefundBatchItem.Status.PENDING, "SESSION_CANCELLED", 1_000_000L, 0L, 1_000_000L);
    when(refundBatchRepository.findByRefundRequestId(REQUEST_ID)).thenReturn(Optional.of(batch));
    when(refundBatchRepository.findById(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(pendingItem));

    RefundBatchProgressResponse progress = service.getRefundBatchByRefundRequestId(REQUEST_ID);

    assertThat(progress.refundBatchId()).isEqualTo(BATCH_ID);
    assertThat(progress.refundRequestId()).isEqualTo(REQUEST_ID);
    assertThat(progress.pendingItems()).isEqualTo(1);
    assertThat(progress.totalItems()).isEqualTo(1);

    UUID unknownRequestId = UUID.randomUUID();
    when(refundBatchRepository.findByRefundRequestId(unknownRequestId))
        .thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.getRefundBatchByRefundRequestId(unknownRequestId))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_REFUND_BATCH_NOT_FOUND);
  }

  @Test
  void retryScheduledStatusUnknownAndSupersededUpdateStatesCleanly() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    OrderCancellation buyerCancel =
        OrderCancellation.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(OrderCancellation.Status.FAILED)
            .build();
    RefundBatchItem item =
        item(RefundBatchItem.Status.PROCESSING, "SESSION_CANCELLED", 1_000_000L, 0L, 1_000_000L);
    RefundBatchItem waitingItem =
        item(
            RefundBatchItem.Status.WAITING_EXISTING_REFUND,
            "SESSION_CANCELLED",
            1_000_000L,
            0L,
            1_000_000L);

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID))
        .thenReturn(Optional.of(buyerCancel));
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(item));
    when(refundBatchItemRepository.findByOrderIdAndStatus(
            ORDER_ID, RefundBatchItem.Status.WAITING_EXISTING_REFUND))
        .thenReturn(List.of(waitingItem));

    service.handleRefundRetryScheduled(
        new RefundRetryScheduledPayload(
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            2,
            NOW.plusSeconds(60),
            "TIMEOUT",
            "Temporary timeout"),
        envelope(UUID.randomUUID(), "REFUND_RETRY_SCHEDULED"));
    assertThat(item.getStatus()).isEqualTo(RefundBatchItem.Status.RETRY_SCHEDULED);

    service.handleRefundStatusUnknown(
        new RefundStatusUnknownPayload(
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            3,
            NOW.plusSeconds(120),
            "UNKNOWN",
            "Query pending"),
        envelope(UUID.randomUUID(), "REFUND_STATUS_UNKNOWN"));
    assertThat(item.getStatus()).isEqualTo(RefundBatchItem.Status.WAITING_PROVIDER_CONFIRMATION);

    service.handleRefundSuperseded(
        new RefundSupersededPayload(
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            buyerCancel.getId().toString(),
            UUID.randomUUID().toString(),
            REQUEST_ID.toString(),
            NOW),
        envelope(UUID.randomUUID(), "REFUND_SUPERSEDED"));
    assertThat(buyerCancel.getStatus()).isEqualTo(OrderCancellation.Status.SUPERSEDED);
    assertThat(waitingItem.getStatus()).isEqualTo(RefundBatchItem.Status.PENDING);
  }

  @Test
  void refundSucceededLocksBatchBeforeItemAndRoutesShortfallToActionRequired() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "SESSION_CANCELLED");
    RefundBatchItem orgItem =
        item(RefundBatchItem.Status.PROCESSING, "SESSION_CANCELLED", 1_000_000L, 0L, 1_000_000L);
    UUID orgRefundId = UUID.randomUUID();

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(orgItem));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 0L, List.of(), 0L));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(orgItem));

    service.handleRefundSucceeded(
        new RefundSucceededPayload(
            orgRefundId.toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            ORG_ID.toString(),
            SESSION_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            "SESSION_CANCELLED",
            "MOMO",
            "momo-short",
            600_000L,
            6_000L,
            "finance-v1",
            "VND",
            NOW),
        envelope(UUID.randomUUID(), "REFUND_SUCCEEDED"));

    InOrder inOrder =
        Mockito.inOrder(
            orderRepository,
            orderCancellationRepository,
            refundBatchRepository,
            refundBatchItemRepository);
    inOrder.verify(orderRepository).findByIdForUpdate(ORDER_ID);
    inOrder.verify(orderCancellationRepository).findByOrderIdForUpdate(ORDER_ID);
    inOrder.verify(refundBatchRepository).findByIdForUpdate(BATCH_ID);
    inOrder
        .verify(refundBatchItemRepository)
        .findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID);

    assertThat(orgItem.getStatus()).isEqualTo(RefundBatchItem.Status.ACTION_REQUIRED);
    assertThat(orgItem.getLastErrorCode()).isEqualTo("REFUND_AMOUNT_SHORTFALL");
    assertThat(batch.getStatus()).isEqualTo(RefundBatch.Status.ACTION_REQUIRED);
    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.PARTIALLY_REFUNDED);
    verify(orderEventProducer, never()).publishOrganizerOrderRefundCompleted(any(), any(), any());
    verify(orderEventProducer, never()).publishRefundBatchCompleted(any(), any(), any());
    verify(orderEventProducer)
        .publishRefundBatchActionRequired(
            any(RefundBatchActionRequiredPayload.class), any(), any());
  }

  @Test
  void organizerCompensationRestoresCancellationPendingOrderToPaidForAnalyticsContract() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "ORGANIZER_COMPENSATION");
    RefundBatchItem orgItem =
        item(
            RefundBatchItem.Status.PROCESSING,
            "ORGANIZER_COMPENSATION",
            1_000_000L,
            0L,
            1_000_000L);
    UUID orgRefundId = UUID.randomUUID();

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(orgItem));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 0L, List.of(), 0L));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(orgItem));

    service.handleRefundSucceeded(
        new RefundSucceededPayload(
            orgRefundId.toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            ORG_ID.toString(),
            SESSION_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            "ORGANIZER_COMPENSATION",
            "MOMO",
            "momo-comp",
            1_000_000L,
            10_000L,
            "finance-v1",
            "VND",
            NOW),
        envelope(UUID.randomUUID(), "REFUND_SUCCEEDED"));

    assertThat(order.getStatus()).isEqualTo(Order.Status.PAID);
    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.FULLY_REFUNDED);
    ArgumentCaptor<OrganizerOrderRefundCompletedPayload> captor =
        ArgumentCaptor.forClass(OrganizerOrderRefundCompletedPayload.class);
    verify(orderEventProducer).publishOrganizerOrderRefundCompleted(captor.capture(), any(), any());
    assertThat(captor.getValue().orderStatus()).isEqualTo("PAID");
  }

  @Test
  void ignoresOutOfOrderRetryAndUnknownEventsAfterActionRequired() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLATION_PENDING);
    RefundBatchItem actionRequiredItem =
        item(
            RefundBatchItem.Status.ACTION_REQUIRED,
            "SESSION_CANCELLED",
            1_000_000L,
            0L,
            1_000_000L);
    actionRequiredItem.setPaymentAttemptCount(5);

    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(refundBatchItemRepository.findByRefundRequestIdAndOrderIdForUpdate(REQUEST_ID, ORDER_ID))
        .thenReturn(Optional.of(actionRequiredItem));

    service.handleRefundRetryScheduled(
        new RefundRetryScheduledPayload(
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            2,
            NOW.plusSeconds(60),
            "TIMEOUT",
            "Late event"),
        envelope(UUID.randomUUID(), "REFUND_RETRY_SCHEDULED"));

    service.handleRefundStatusUnknown(
        new RefundStatusUnknownPayload(
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            ORDER_ID.toString(),
            null,
            REQUEST_ID.toString(),
            BATCH_ID.toString(),
            "ORGANIZER_REFUND",
            3,
            NOW.plusSeconds(120),
            "UNKNOWN",
            "Late event"),
        envelope(UUID.randomUUID(), "REFUND_STATUS_UNKNOWN"));

    assertThat(actionRequiredItem.getStatus()).isEqualTo(RefundBatchItem.Status.ACTION_REQUIRED);
    assertThat(actionRequiredItem.getPaymentAttemptCount()).isEqualTo(5);
    verify(refundBatchItemRepository, never()).save(any());
  }

  @Test
  void updatesBatchTotalAdditionalRefundAmountWhenWaitingItemRecalculates() {
    Order order = paidOrder(ORDER_ID, 1_000_000L, Order.Status.CANCELLED);
    RefundBatch batch = batch(RefundBatch.Status.PROCESSING, "SESSION_CANCELLED");
    RefundBatchItem item =
        item(RefundBatchItem.Status.PENDING, "SESSION_CANCELLED", 1_000_000L, 0L, 1_000_000L);

    when(refundBatchItemRepository.findById(ITEM_ID)).thenReturn(Optional.of(item));
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderIdForUpdate(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchRepository.findByIdForUpdate(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByIdForUpdate(ITEM_ID)).thenReturn(Optional.of(item));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, ITEM_ID))
        .thenReturn(
            new PaymentRefundSummaryPort.OrderRefundSummary(700_000L, 0L, List.of(), 7_000L));

    service.processPendingItem(ITEM_ID);

    assertThat(item.getRefundAmount()).isEqualTo(300_000L);
    assertThat(batch.getTotalAdditionalRefundAmount()).isEqualTo(300_000L);

    when(refundBatchRepository.findById(BATCH_ID)).thenReturn(Optional.of(batch));
    when(refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(BATCH_ID))
        .thenReturn(List.of(item));
    RefundBatchProgressResponse progress = service.getRefundBatch(BATCH_ID);
    assertThat(progress.totalAdditionalRefundAmount()).isEqualTo(300_000L);
  }

  private static Order paidOrder(UUID id, long payableAmount, Order.Status status) {
    return Order.builder()
        .id(id)
        .buyerAccountId(UUID.randomUUID())
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionId(SESSION_ID)
        .sessionStartAt(NOW.plusSeconds(86_400))
        .status(status)
        .refundStatus(Order.RefundStatus.NONE)
        .subtotalAmount(payableAmount)
        .payableAmount(payableAmount)
        .paymentTransactionId(UUID.randomUUID())
        .gatewayPaymentFeeAmount(20_000L)
        .feeConfigVersion("finance-v1")
        .paidAt(NOW.minusSeconds(3600))
        .build();
  }

  private static OrderItem orderItem() {
    return OrderItem.builder()
        .id(UUID.randomUUID())
        .orderId(ORDER_ID)
        .sessionId(SESSION_ID)
        .ticketClassId(UUID.randomUUID())
        .ticketClassName("VIP")
        .quantity(1)
        .listPrice(1_000_000L)
        .salePrice(1_000_000L)
        .paidPrice(1_000_000L)
        .platformFeeRateBp(500)
        .platformFeeAmount(50_000L)
        .status(OrderItem.Status.VALID)
        .build();
  }

  private static RefundBatch batch(RefundBatch.Status status, String reasonType) {
    return RefundBatch.builder()
        .id(BATCH_ID)
        .refundRequestId(REQUEST_ID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionIds(new UUID[] {SESSION_ID})
        .reasonType(reasonType)
        .feeConfigVersion("finance-v1")
        .status(status)
        .totalItems(1)
        .totalTargetRefundAmount(1_000_000L)
        .totalAdditionalRefundAmount(1_000_000L)
        .currency("VND")
        .build();
  }

  private static RefundBatchItem item(
      RefundBatchItem.Status status,
      String reasonType,
      long target,
      long previous,
      long additional) {
    return RefundBatchItem.builder()
        .id(ITEM_ID)
        .refundBatchId(BATCH_ID)
        .refundRequestId(REQUEST_ID)
        .orderId(ORDER_ID)
        .sessionId(SESSION_ID)
        .reasonType(reasonType)
        .targetRefundAmount(target)
        .previousRefundedAmount(previous)
        .refundAmount(additional)
        .currency("VND")
        .status(status)
        .idempotencyKey(REQUEST_ID + ":" + ORDER_ID)
        .feeConfigVersion("finance-v1")
        .build();
  }

  private static EventEnvelope envelope(UUID eventId, String eventType) {
    return new EventEnvelope(eventId, eventType, 1, NOW, "payment-service", null, null, null);
  }
}
