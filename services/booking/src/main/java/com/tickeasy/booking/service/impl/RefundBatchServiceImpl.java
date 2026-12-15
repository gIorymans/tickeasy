package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.model.dto.catalog.OrganizerRefundApprovedPayload;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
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
import com.tickeasy.booking.service.RefundBatchService;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class RefundBatchServiceImpl implements RefundBatchService {

  private static final String CURRENCY_VND = "VND";
  private static final String SOURCE_BUYER_CANCELLATION = "BUYER_CANCELLATION";
  private static final String SOURCE_ORGANIZER_REFUND = "ORGANIZER_REFUND";
  private static final String REASON_BUYER_CANCELLED = "BUYER_CANCELLED";
  private static final String REASON_REFUND_AMOUNT_SHORTFALL = "REFUND_AMOUNT_SHORTFALL";

  private static final Set<String> CANCELLATION_REASON_TYPES =
      Set.of("SESSION_CANCELLED", "EVENT_CANCELLED", "EVENT_INTERRUPTED");

  private final OrderRepository orderRepository;
  private final OrderItemRepository orderItemRepository;
  private final OrderCancellationRepository orderCancellationRepository;
  private final RefundBatchRepository refundBatchRepository;
  private final RefundBatchItemRepository refundBatchItemRepository;
  private final OrderEventProducer orderEventProducer;
  private final PaymentRefundPort paymentRefundPort;
  private final PaymentRefundSummaryPort paymentRefundSummaryPort;
  private final EventWaitingRoomRedisRepository waitingRoomRepository;
  private final RefundProperties refundProperties;
  private final Clock clock;

  @Override
  @Transactional
  public void prepareBatch(
      OrganizerRefundApprovedPayload payload, String correlationId, String causationId) {
    UUID refundRequestId = UUID.fromString(payload.refundRequestId());
    if (refundBatchRepository.findByRefundRequestId(refundRequestId).isPresent()) {
      log.info("Refund batch for request {} already exists; skipping", refundRequestId);
      return;
    }

    Instant now = Instant.now(clock);
    UUID eventId = UUID.fromString(payload.catalogEventId());
    UUID orgId = UUID.fromString(payload.orgId());
    List<UUID> sessionIds = payload.sessionIds().stream().map(UUID::fromString).toList();

    RefundBatch batch =
        RefundBatch.builder()
            .refundRequestId(refundRequestId)
            .eventId(eventId)
            .orgId(orgId)
            .sessionIds(sessionIds.toArray(UUID[]::new))
            .reasonType(payload.reasonType())
            .feeConfigVersion(payload.feeConfigVersion())
            .status(RefundBatch.Status.PREPARING)
            .totalItems(0)
            .totalTargetRefundAmount(0L)
            .totalAdditionalRefundAmount(0L)
            .currency(CURRENCY_VND)
            .build();
    batch = refundBatchRepository.saveAndFlush(batch);

    int pageSize = Math.max(1, refundProperties.getPreparePageSize());
    int pageNumber = 0;
    int totalItems = 0;
    long totalTarget = 0L;
    long totalAdditional = 0L;

    Page<Order> orderPage;
    do {
      orderPage =
          orderRepository.findPaidByEventIdAndSessionIdIn(
              eventId, sessionIds, PageRequest.of(pageNumber, pageSize));
      List<RefundBatchItem> batchItems = new ArrayList<>(orderPage.getNumberOfElements());
      for (Order order : orderPage.getContent()) {
        PaymentRefundSummaryPort.OrderRefundSummary summary =
            paymentRefundSummaryPort.getOrderRefundSummary(order.getId());
        long targetAmount = Math.max(0L, order.getPayableAmount());
        long previousRefunded = Math.min(targetAmount, summary.successfulRefundedAmount());
        long additionalRefund = Math.max(targetAmount - previousRefunded, 0L);

        totalItems++;
        totalTarget += targetAmount;
        totalAdditional += additionalRefund;

        batchItems.add(
            RefundBatchItem.builder()
                .refundBatchId(batch.getId())
                .refundRequestId(refundRequestId)
                .orderId(order.getId())
                .sessionId(order.getSessionId())
                .reasonType(payload.reasonType())
                .targetRefundAmount(targetAmount)
                .previousRefundedAmount(previousRefunded)
                .refundAmount(additionalRefund)
                .currency(CURRENCY_VND)
                .status(RefundBatchItem.Status.PENDING)
                .idempotencyKey(refundRequestId + ":" + order.getId())
                .feeConfigVersion(payload.feeConfigVersion())
                .paymentAttemptCount(0)
                .manualRetryCount(0)
                .build());
      }
      if (!batchItems.isEmpty()) {
        refundBatchItemRepository.saveAll(batchItems);
      }
      pageNumber++;
    } while (orderPage.hasNext());

    batch.setTotalItems(totalItems);
    batch.setTotalTargetRefundAmount(totalTarget);
    batch.setTotalAdditionalRefundAmount(totalAdditional);
    batch.setStatus(RefundBatch.Status.AWAITING_FUNDING);
    batch.setPreparedAt(now);
    refundBatchRepository.save(batch);

    RefundBatchPreparedPayload preparedPayload =
        new RefundBatchPreparedPayload(
            batch.getId(),
            refundRequestId,
            eventId,
            orgId,
            sessionIds,
            batch.getReasonType(),
            totalItems,
            totalTarget,
            totalAdditional,
            CURRENCY_VND,
            now);
    orderEventProducer.publishRefundBatchPrepared(preparedPayload, correlationId, causationId);
    // Catalog cancels the sessions when it approves this refund; their waiting room queues close.
    if (isCancellationReason(payload.reasonType())) {
      waitingRoomRepository.markCancelled(payload.sessionIds());
    }
    log.info(
        "Prepared refund batch {} for request {} ({} items, additional={})",
        batch.getId(),
        refundRequestId,
        totalItems,
        totalAdditional);
  }

  @Override
  @Transactional
  public void handleFundingAvailable(
      RefundFundingAvailablePayload payload, String correlationId, String causationId) {
    UUID batchId = UUID.fromString(payload.refundBatchId());
    RefundBatch batch = refundBatchRepository.findByIdForUpdate(batchId).orElse(null);
    if (batch == null) {
      log.warn("REFUND_FUNDING_AVAILABLE references unknown batch {}", batchId);
      return;
    }
    if (batch.getStatus() != RefundBatch.Status.AWAITING_FUNDING) {
      log.info(
          "Ignoring REFUND_FUNDING_AVAILABLE for batch {} in status {}",
          batchId,
          batch.getStatus());
      return;
    }

    Instant now = Instant.now(clock);
    batch.setStatus(RefundBatch.Status.PROCESSING);
    batch.setStartedAt(now);
    refundBatchRepository.save(batch);

    RefundBatchProcessingStartedPayload startedPayload =
        new RefundBatchProcessingStartedPayload(
            batch.getId(),
            batch.getRefundRequestId(),
            batch.getEventId(),
            batch.getOrgId(),
            batch.getTotalItems(),
            now);
    orderEventProducer.publishRefundBatchProcessingStarted(
        startedPayload, correlationId, causationId);

    if (batch.getTotalItems() == 0) {
      reconcileBatchStatus(batch, correlationId, causationId, now);
    }
  }

  @Override
  @Transactional
  public void processPendingItem(UUID itemId) {
    Optional<RefundBatchItem> snapshotOpt = refundBatchItemRepository.findById(itemId);
    if (snapshotOpt.isEmpty() || snapshotOpt.get().getStatus() != RefundBatchItem.Status.PENDING) {
      return;
    }
    UUID orderId = snapshotOpt.get().getOrderId();
    UUID batchId = snapshotOpt.get().getRefundBatchId();

    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      return;
    }
    Optional<OrderCancellation> buyerCancellationOpt =
        orderCancellationRepository.findByOrderIdForUpdate(orderId);
    RefundBatch batch = refundBatchRepository.findByIdForUpdate(batchId).orElse(null);
    RefundBatchItem item = refundBatchItemRepository.findByIdForUpdate(itemId).orElse(null);
    if (batch == null
        || item == null
        || batch.getStatus() != RefundBatch.Status.PROCESSING
        || item.getStatus() != RefundBatchItem.Status.PENDING) {
      return;
    }

    PaymentRefundSummaryPort.OrderRefundSummary summary =
        paymentRefundSummaryPort.getOrderRefundSummary(orderId, item.getId());
    boolean buyerInProgress =
        buyerCancellationOpt
            .map(
                c ->
                    c.getStatus() == OrderCancellation.Status.PENDING
                        || c.getStatus() == OrderCancellation.Status.PROCESSING)
            .orElse(false);

    if (buyerInProgress || summary.pendingRefundAmount() > 0L) {
      item.setStatus(RefundBatchItem.Status.WAITING_EXISTING_REFUND);
      refundBatchItemRepository.save(item);
      log.info("Batch item {} for order {} waiting for existing refund to finish", itemId, orderId);
      return;
    }

    Instant now = Instant.now(clock);
    long targetAmount = Math.max(0L, order.getPayableAmount());
    long alreadyRefunded = Math.min(targetAmount, summary.successfulRefundedAmount());
    long remaining = Math.max(targetAmount - alreadyRefunded, 0L);
    long previousItemRefundAmount = item.getRefundAmount();

    if (remaining == 0L) {
      item.setPreviousRefundedAmount(alreadyRefunded);
      item.setRefundAmount(0L);
      item.setStatus(RefundBatchItem.Status.SUCCEEDED);
      item.setSucceededAt(now);
      refundBatchItemRepository.saveAndFlush(item);

      if (previousItemRefundAmount != 0L) {
        batch.setTotalAdditionalRefundAmount(
            Math.max(0L, batch.getTotalAdditionalRefundAmount() - previousItemRefundAmount));
        refundBatchRepository.save(batch);
      }

      order.setRefundStatus(Order.RefundStatus.FULLY_REFUNDED);
      if (isCancellationReason(item.getReasonType())) {
        if (order.getStatus() != Order.Status.CANCELLED) {
          order.setStatus(Order.Status.CANCELLED);
          order.setCancelledAt(now);
          cancelOrderItems(orderId);
        }
      } else if (order.getStatus() == Order.Status.CANCELLATION_PENDING) {
        order.setStatus(Order.Status.PAID);
      }
      orderRepository.save(order);

      emitOrganizerOrderRefundCompleted(
          order,
          batch,
          item,
          buyerCancellationOpt.map(OrderCancellation::getId).orElse(null),
          summary.successfulRefundIds(),
          targetAmount,
          summary.totalRefundGatewayFeeAmount(),
          resolveFeeConfigVersion(batch, order),
          now,
          null,
          null);
      reconcileBatchStatus(batch, null, null, now);
      return;
    }

    item.setPreviousRefundedAmount(alreadyRefunded);
    item.setRefundAmount(remaining);
    item.setStatus(RefundBatchItem.Status.PROCESSING);
    item.setProcessingStartedAt(now);
    refundBatchItemRepository.save(item);
    if (previousItemRefundAmount != remaining) {
      batch.setTotalAdditionalRefundAmount(
          Math.max(
              0L, batch.getTotalAdditionalRefundAmount() - previousItemRefundAmount + remaining));
      refundBatchRepository.save(batch);
    }

    order.setRefundStatus(Order.RefundStatus.PENDING);
    if (isCancellationReason(item.getReasonType()) && order.getStatus() == Order.Status.PAID) {
      order.setStatus(Order.Status.CANCELLATION_PENDING);
    }
    orderRepository.save(order);

    OrderRefundRequestedPayload refundPayload =
        new OrderRefundRequestedPayload(
            order.getId(),
            order.getEventId(),
            order.getOrgId(),
            order.getSessionId(),
            order.getBuyerAccountId(),
            order.getPaymentTransactionId(),
            null,
            item.getRefundRequestId(),
            item.getRefundBatchId(),
            SOURCE_ORGANIZER_REFUND,
            item.getReasonType(),
            remaining,
            CURRENCY_VND,
            item.getIdempotencyKey(),
            resolveFeeConfigVersion(batch, order),
            now);
    paymentRefundPort.requestRefund(refundPayload, null, null);
  }

  @Override
  @Transactional
  public void handleRefundSucceeded(RefundSucceededPayload payload, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payload.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      log.warn("REFUND_SUCCEEDED {} for unknown order {}", envelope.eventId(), orderId);
      return;
    }

    String correlationId = envelope.correlationId();
    String causationId = envelope.eventId().toString();
    UUID refundId = UUID.fromString(payload.refundId());

    if (SOURCE_BUYER_CANCELLATION.equals(payload.sourceType())) {
      OrderCancellation cancellation =
          orderCancellationRepository.findByOrderIdForUpdate(orderId).orElse(null);
      if (cancellation == null) {
        log.warn("REFUND_SUCCEEDED {} has no buyer cancellation for order {}", refundId, orderId);
        return;
      }
      if (cancellation.getStatus() == OrderCancellation.Status.COMPLETED
          || cancellation.getStatus() == OrderCancellation.Status.REJECTED
          || cancellation.getStatus() == OrderCancellation.Status.SUPERSEDED) {
        return;
      }

      long confirmedAmount =
          Math.min(order.getPayableAmount(), Math.max(0L, payload.refundAmount()));
      cancellation.setStatus(OrderCancellation.Status.COMPLETED);
      cancellation.setPaymentRefundId(refundId);
      cancellation.setRefundAmount(confirmedAmount);
      cancellation.setRetainedAmount(Math.max(0L, order.getPayableAmount() - confirmedAmount));
      cancellation.setGatewayRefundFeeAmount(payload.gatewayFeeAmount());
      cancellation.setFeeConfigVersion(payload.feeConfigVersion());
      cancellation.setFailureCode(null);
      cancellation.setCompletedAt(payload.completedAt());
      orderCancellationRepository.saveAndFlush(cancellation);

      order.setStatus(Order.Status.CANCELLED);
      order.setCancelledAt(payload.completedAt());
      cancelOrderItems(orderId);

      PaymentRefundSummaryPort.OrderRefundSummary summary =
          paymentRefundSummaryPort.getOrderRefundSummary(orderId);
      long totalSuccessful = Math.min(order.getPayableAmount(), summary.successfulRefundedAmount());
      order.setRefundStatus(
          resolveOrderRefundStatus(
              totalSuccessful, summary.pendingRefundAmount(), order.getPayableAmount()));
      orderRepository.save(order);

      OrderCancelledPayload cancelledPayload =
          buildBuyerCancelledPayload(order, cancellation, totalSuccessful, payload);
      orderEventProducer.publishCancelled(cancelledPayload, correlationId, causationId);
      wakeWaitingBatchItems(orderId);
      return;
    }

    UUID refundRequestId = parseUuid(payload.refundRequestId());
    if (refundRequestId == null) {
      log.warn("ORGANIZER_REFUND REFUND_SUCCEEDED {} missing refundRequestId", refundId);
      return;
    }
    UUID batchId = resolveBatchId(payload.refundBatchId(), refundRequestId, orderId);
    if (batchId == null) {
      log.warn(
          "REFUND_SUCCEEDED {} has no batch item for request {} order {}",
          refundId,
          refundRequestId,
          orderId);
      return;
    }

    Optional<OrderCancellation> buyerCancellationOpt =
        orderCancellationRepository.findByOrderIdForUpdate(orderId);
    RefundBatch batch = refundBatchRepository.findByIdForUpdate(batchId).orElse(null);
    RefundBatchItem item =
        refundBatchItemRepository
            .findByRefundRequestIdAndOrderIdForUpdate(refundRequestId, orderId)
            .orElse(null);
    if (batch == null || item == null || item.getStatus() == RefundBatchItem.Status.SUCCEEDED) {
      return;
    }

    PaymentRefundSummaryPort.OrderRefundSummary priorSummary =
        paymentRefundSummaryPort.getOrderRefundSummary(orderId, item.getId());
    long confirmedItemRefund = Math.max(0L, payload.refundAmount());
    long totalSuccessful =
        Math.min(
            order.getPayableAmount(),
            priorSummary.successfulRefundedAmount() + confirmedItemRefund);

    long previousItemRefundAmount = item.getRefundAmount();
    item.setPaymentRefundId(refundId);
    item.setGatewayRefundFeeAmount(payload.gatewayFeeAmount());
    item.setFeeConfigVersion(payload.feeConfigVersion());
    item.setRefundAmount(confirmedItemRefund);
    item.setLastErrorCode(null);
    item.setLastErrorMessage(null);
    item.setNextRetryAt(null);
    if (previousItemRefundAmount != confirmedItemRefund) {
      batch.setTotalAdditionalRefundAmount(
          Math.max(
              0L,
              batch.getTotalAdditionalRefundAmount()
                  - previousItemRefundAmount
                  + confirmedItemRefund));
      refundBatchRepository.save(batch);
    }

    if (totalSuccessful >= order.getPayableAmount()) {
      item.setStatus(RefundBatchItem.Status.SUCCEEDED);
      item.setSucceededAt(payload.completedAt());
      item.setActionRequiredReason(null);
      refundBatchItemRepository.saveAndFlush(item);

      order.setRefundStatus(Order.RefundStatus.FULLY_REFUNDED);
      if (isCancellationReason(item.getReasonType())) {
        if (order.getStatus() != Order.Status.CANCELLED) {
          order.setStatus(Order.Status.CANCELLED);
          order.setCancelledAt(payload.completedAt());
          cancelOrderItems(orderId);
        }
      } else if (order.getStatus() == Order.Status.CANCELLATION_PENDING) {
        order.setStatus(Order.Status.PAID);
      }
      orderRepository.save(order);

      Set<UUID> combinedIds = new LinkedHashSet<>(priorSummary.successfulRefundIds());
      combinedIds.add(refundId);
      List<UUID> refundIds = List.copyOf(combinedIds);
      long totalRefundGatewayFee =
          priorSummary.totalRefundGatewayFeeAmount() + payload.gatewayFeeAmount();
      String feeConfigVersion =
          hasText(payload.feeConfigVersion())
              ? payload.feeConfigVersion()
              : resolveFeeConfigVersion(batch, order);
      emitOrganizerOrderRefundCompleted(
          order,
          batch,
          item,
          buyerCancellationOpt.map(OrderCancellation::getId).orElse(null),
          refundIds,
          totalSuccessful,
          totalRefundGatewayFee,
          feeConfigVersion,
          payload.completedAt(),
          correlationId,
          causationId);
    } else {
      item.setStatus(RefundBatchItem.Status.ACTION_REQUIRED);
      item.setFailedAt(payload.completedAt());
      item.setLastErrorCode(REASON_REFUND_AMOUNT_SHORTFALL);
      item.setLastErrorMessage(
          "Refunded total "
              + totalSuccessful
              + " is below payableAmount "
              + order.getPayableAmount());
      item.setActionRequiredReason(
          REASON_REFUND_AMOUNT_SHORTFALL
              + ": totalSuccessful="
              + totalSuccessful
              + " < payableAmount="
              + order.getPayableAmount());
      refundBatchItemRepository.saveAndFlush(item);

      order.setRefundStatus(
          resolveOrderRefundStatus(
              totalSuccessful, priorSummary.pendingRefundAmount(), order.getPayableAmount()));
      orderRepository.save(order);
    }

    reconcileBatchStatus(batch, correlationId, causationId, payload.completedAt());
  }

  @Override
  @Transactional
  public void handleRefundFailed(RefundFailedPayload payload, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payload.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      return;
    }

    UUID refundId = UUID.fromString(payload.refundId());
    if (SOURCE_BUYER_CANCELLATION.equals(payload.sourceType())) {
      OrderCancellation cancellation =
          orderCancellationRepository.findByOrderIdForUpdate(orderId).orElse(null);
      if (cancellation == null
          || cancellation.getStatus() == OrderCancellation.Status.COMPLETED
          || cancellation.getStatus() == OrderCancellation.Status.SUPERSEDED) {
        return;
      }
      cancellation.setStatus(OrderCancellation.Status.FAILED);
      cancellation.setPaymentRefundId(refundId);
      cancellation.setFailureCode(payload.errorCode());
      orderCancellationRepository.save(cancellation);
      wakeWaitingBatchItems(orderId);
      return;
    }

    UUID refundRequestId = parseUuid(payload.refundRequestId());
    if (refundRequestId == null) {
      return;
    }
    UUID batchId = resolveBatchId(payload.refundBatchId(), refundRequestId, orderId);
    if (batchId == null) {
      return;
    }
    RefundBatch batch = refundBatchRepository.findByIdForUpdate(batchId).orElse(null);
    RefundBatchItem item =
        refundBatchItemRepository
            .findByRefundRequestIdAndOrderIdForUpdate(refundRequestId, orderId)
            .orElse(null);
    if (batch == null || item == null || item.getStatus() == RefundBatchItem.Status.SUCCEEDED) {
      return;
    }

    item.setStatus(RefundBatchItem.Status.ACTION_REQUIRED);
    item.setPaymentRefundId(refundId);
    item.setPaymentAttemptCount(payload.attemptCount());
    item.setFailedAt(payload.failedAt());
    item.setNextRetryAt(null);
    item.setLastErrorCode(payload.errorCode());
    item.setLastErrorMessage(payload.errorMessage());
    item.setActionRequiredReason(payload.errorCode() + ": " + payload.errorMessage());
    refundBatchItemRepository.saveAndFlush(item);

    reconcileBatchStatus(
        batch, envelope.correlationId(), envelope.eventId().toString(), payload.failedAt());
  }

  @Override
  @Transactional
  public void handleRefundRetryScheduled(
      RefundRetryScheduledPayload payload, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payload.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      return;
    }
    UUID refundId = UUID.fromString(payload.refundId());

    if (SOURCE_BUYER_CANCELLATION.equals(payload.sourceType())) {
      OrderCancellation cancellation =
          orderCancellationRepository.findByOrderIdForUpdate(orderId).orElse(null);
      if (cancellation != null && cancellation.getStatus() == OrderCancellation.Status.PROCESSING) {
        cancellation.setPaymentRefundId(refundId);
        cancellation.setFailureCode(payload.errorCode());
        orderCancellationRepository.save(cancellation);
      }
      return;
    }

    UUID refundRequestId = parseUuid(payload.refundRequestId());
    if (refundRequestId == null) {
      return;
    }
    RefundBatchItem item =
        refundBatchItemRepository
            .findByRefundRequestIdAndOrderIdForUpdate(refundRequestId, orderId)
            .orElse(null);
    if (item == null
        || item.getStatus() == RefundBatchItem.Status.SUCCEEDED
        || item.getStatus() == RefundBatchItem.Status.ACTION_REQUIRED
        || payload.attemptCount() < item.getPaymentAttemptCount()) {
      return;
    }
    item.setStatus(RefundBatchItem.Status.RETRY_SCHEDULED);
    item.setPaymentRefundId(refundId);
    item.setPaymentAttemptCount(payload.attemptCount());
    item.setNextRetryAt(payload.nextRetryAt());
    item.setLastErrorCode(payload.errorCode());
    item.setLastErrorMessage(payload.errorMessage());
    refundBatchItemRepository.save(item);
  }

  @Override
  @Transactional
  public void handleRefundStatusUnknown(
      RefundStatusUnknownPayload payload, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payload.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      return;
    }
    UUID refundId = UUID.fromString(payload.refundId());

    if (SOURCE_BUYER_CANCELLATION.equals(payload.sourceType())) {
      OrderCancellation cancellation =
          orderCancellationRepository.findByOrderIdForUpdate(orderId).orElse(null);
      if (cancellation != null && cancellation.getStatus() == OrderCancellation.Status.PROCESSING) {
        cancellation.setPaymentRefundId(refundId);
        orderCancellationRepository.save(cancellation);
      }
      return;
    }

    UUID refundRequestId = parseUuid(payload.refundRequestId());
    if (refundRequestId == null) {
      return;
    }
    RefundBatchItem item =
        refundBatchItemRepository
            .findByRefundRequestIdAndOrderIdForUpdate(refundRequestId, orderId)
            .orElse(null);
    if (item == null
        || item.getStatus() == RefundBatchItem.Status.SUCCEEDED
        || item.getStatus() == RefundBatchItem.Status.ACTION_REQUIRED
        || payload.attemptCount() < item.getPaymentAttemptCount()) {
      return;
    }
    item.setStatus(RefundBatchItem.Status.WAITING_PROVIDER_CONFIRMATION);
    item.setPaymentRefundId(refundId);
    item.setPaymentAttemptCount(payload.attemptCount());
    item.setNextRetryAt(payload.nextQueryAt());
    if (hasText(payload.providerStatus())) {
      item.setLastErrorCode(payload.providerStatus());
    }
    if (hasText(payload.errorMessage())) {
      item.setLastErrorMessage(payload.errorMessage());
    }
    refundBatchItemRepository.save(item);
  }

  @Override
  @Transactional
  public void handleRefundSuperseded(RefundSupersededPayload payload, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payload.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      return;
    }
    OrderCancellation cancellation =
        orderCancellationRepository.findByOrderIdForUpdate(orderId).orElse(null);
    if (cancellation != null && cancellation.getStatus() != OrderCancellation.Status.COMPLETED) {
      cancellation.setStatus(OrderCancellation.Status.SUPERSEDED);
      cancellation.setCompletedAt(
          payload.supersededAt() != null ? payload.supersededAt() : Instant.now(clock));
      orderCancellationRepository.save(cancellation);
    }
    UUID refundRequestId = parseUuid(payload.refundRequestId());
    if (refundRequestId != null) {
      refundBatchRepository
          .findByRefundRequestId(refundRequestId)
          .ifPresent(
              batch -> {
                if (!isCancellationReason(batch.getReasonType())
                    && order.getStatus() == Order.Status.CANCELLATION_PENDING) {
                  order.setStatus(Order.Status.PAID);
                  orderRepository.save(order);
                }
              });
    }
    wakeWaitingBatchItems(orderId);
  }

  @Override
  @Transactional(readOnly = true)
  public RefundBatchProgressResponse getRefundBatch(UUID refundBatchId) {
    RefundBatch batch =
        refundBatchRepository
            .findById(refundBatchId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_REFUND_BATCH_NOT_FOUND));
    List<RefundBatchItem> items =
        refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(refundBatchId);

    int pendingItems = 0;
    int waitingExistingRefundItems = 0;
    int processingItems = 0;
    int waitingProviderConfirmationItems = 0;
    int retryScheduledItems = 0;
    int actionRequiredItems = 0;
    int succeededItems = 0;
    long totalAdditionalRefundAmount = 0L;
    long succeededTargetRefundAmount = 0L;

    List<RefundBatchItemResponse> itemResponses = new ArrayList<>(items.size());
    for (RefundBatchItem item : items) {
      totalAdditionalRefundAmount += item.getRefundAmount();
      switch (item.getStatus()) {
        case PENDING -> pendingItems++;
        case WAITING_EXISTING_REFUND -> waitingExistingRefundItems++;
        case PROCESSING -> processingItems++;
        case WAITING_PROVIDER_CONFIRMATION -> waitingProviderConfirmationItems++;
        case RETRY_SCHEDULED -> retryScheduledItems++;
        case ACTION_REQUIRED -> actionRequiredItems++;
        case SUCCEEDED -> {
          succeededItems++;
          succeededTargetRefundAmount += item.getTargetRefundAmount();
        }
      }
      itemResponses.add(toItemResponse(item));
    }

    return new RefundBatchProgressResponse(
        batch.getId(),
        batch.getRefundRequestId(),
        batch.getEventId(),
        batch.getOrgId(),
        batch.getSessionIds() == null ? List.of() : Arrays.asList(batch.getSessionIds()),
        batch.getReasonType(),
        batch.getFeeConfigVersion(),
        batch.getStatus(),
        batch.getCurrency(),
        batch.getTotalItems(),
        pendingItems,
        waitingExistingRefundItems,
        processingItems,
        waitingProviderConfirmationItems,
        retryScheduledItems,
        actionRequiredItems,
        succeededItems,
        batch.getTotalTargetRefundAmount(),
        totalAdditionalRefundAmount,
        succeededTargetRefundAmount,
        batch.getPreparedAt(),
        batch.getStartedAt(),
        batch.getCompletedAt(),
        batch.getCreatedAt(),
        batch.getUpdatedAt(),
        itemResponses);
  }

  @Override
  @Transactional(readOnly = true)
  public RefundBatchProgressResponse getRefundBatchByRefundRequestId(UUID refundRequestId) {
    return getRefundBatch(
        refundBatchRepository
            .findByRefundRequestId(refundRequestId)
            .map(RefundBatch::getId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_REFUND_BATCH_NOT_FOUND)));
  }

  @Override
  @Transactional
  public RefundBatchItemResponse retryActionRequiredItem(
      UUID refundBatchId, UUID itemId, UUID adminAccountId) {
    RefundBatch batch =
        refundBatchRepository
            .findByIdForUpdate(refundBatchId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_REFUND_BATCH_NOT_FOUND));
    RefundBatchItem item =
        refundBatchItemRepository
            .findByIdAndRefundBatchIdForUpdate(itemId, refundBatchId)
            .orElseThrow(
                () -> new BusinessException(ErrorCode.BOOKING_REFUND_BATCH_ITEM_NOT_FOUND));

    if (item.getStatus() != RefundBatchItem.Status.ACTION_REQUIRED) {
      throw new BusinessException(ErrorCode.BOOKING_REFUND_ITEM_NOT_RETRYABLE);
    }

    Instant now = Instant.now(clock);
    item.setStatus(RefundBatchItem.Status.PENDING);
    item.setManualRetryCount(item.getManualRetryCount() + 1);
    item.setActionRequiredReason(null);
    item.setNextRetryAt(null);
    item.setFailedAt(null);

    batch.setStatus(RefundBatch.Status.PROCESSING);
    refundBatchItemRepository.save(item);
    refundBatchRepository.save(batch);

    RefundBatchRetryStartedPayload retryPayload =
        new RefundBatchRetryStartedPayload(
            batch.getId(),
            batch.getRefundRequestId(),
            item.getId(),
            item.getOrderId(),
            batch.getEventId(),
            batch.getOrgId(),
            item.getManualRetryCount(),
            adminAccountId,
            now);
    orderEventProducer.publishRefundBatchRetryStarted(retryPayload, null, null);
    log.info(
        "Admin {} queued manual retry #{} for refund batch item {} (key={})",
        adminAccountId,
        item.getManualRetryCount(),
        item.getId(),
        item.getIdempotencyKey());
    return toItemResponse(item);
  }

  private void wakeWaitingBatchItems(UUID orderId) {
    List<RefundBatchItem> waitingItems =
        refundBatchItemRepository.findByOrderIdAndStatus(
            orderId, RefundBatchItem.Status.WAITING_EXISTING_REFUND);
    if (waitingItems.isEmpty()) {
      return;
    }
    for (RefundBatchItem waitingItem : waitingItems) {
      waitingItem.setStatus(RefundBatchItem.Status.PENDING);
    }
    refundBatchItemRepository.saveAll(waitingItems);
    log.info(
        "Woke {} WAITING_EXISTING_REFUND batch items for order {}", waitingItems.size(), orderId);
  }

  private void reconcileBatchStatus(
      RefundBatch batch, String correlationId, String causationId, Instant occurredAt) {
    List<RefundBatchItem> items =
        refundBatchItemRepository.findByRefundBatchIdOrderByCreatedAtAscIdAsc(batch.getId());
    int succeededCount = 0;
    int autoProgressingCount = 0;
    int actionRequiredCount = 0;
    long totalAdditionalRefundAmount = 0L;

    for (RefundBatchItem item : items) {
      totalAdditionalRefundAmount += item.getRefundAmount();
      switch (item.getStatus()) {
        case SUCCEEDED -> succeededCount++;
        case ACTION_REQUIRED -> actionRequiredCount++;
        case PENDING,
                WAITING_EXISTING_REFUND,
                PROCESSING,
                WAITING_PROVIDER_CONFIRMATION,
                RETRY_SCHEDULED ->
            autoProgressingCount++;
      }
    }

    if (succeededCount == items.size()) {
      if (batch.getStatus() != RefundBatch.Status.COMPLETED) {
        batch.setStatus(RefundBatch.Status.COMPLETED);
        batch.setCompletedAt(occurredAt);
        batch.setTotalAdditionalRefundAmount(totalAdditionalRefundAmount);
        refundBatchRepository.save(batch);
        RefundBatchCompletedPayload completedPayload =
            new RefundBatchCompletedPayload(
                batch.getId(),
                batch.getRefundRequestId(),
                batch.getEventId(),
                batch.getOrgId(),
                batch.getSessionIds() == null ? List.of() : Arrays.asList(batch.getSessionIds()),
                batch.getReasonType(),
                batch.getTotalItems(),
                succeededCount,
                batch.getTotalTargetRefundAmount(),
                totalAdditionalRefundAmount,
                CURRENCY_VND,
                occurredAt);
        orderEventProducer.publishRefundBatchCompleted(
            completedPayload, correlationId, causationId);
      }
      return;
    }

    if (autoProgressingCount == 0 && actionRequiredCount > 0) {
      if (batch.getStatus() != RefundBatch.Status.ACTION_REQUIRED) {
        batch.setStatus(RefundBatch.Status.ACTION_REQUIRED);
        refundBatchRepository.save(batch);
        RefundBatchActionRequiredPayload actionRequiredPayload =
            new RefundBatchActionRequiredPayload(
                batch.getId(),
                batch.getRefundRequestId(),
                batch.getEventId(),
                batch.getOrgId(),
                actionRequiredCount,
                occurredAt);
        orderEventProducer.publishRefundBatchActionRequired(
            actionRequiredPayload, correlationId, causationId);
      }
    }
  }

  private void cancelOrderItems(UUID orderId) {
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
    for (OrderItem orderItem : items) {
      orderItem.setStatus(OrderItem.Status.CANCELLED);
    }
    if (!items.isEmpty()) {
      orderItemRepository.saveAll(items);
    }
  }

  private void emitOrganizerOrderRefundCompleted(
      Order order,
      RefundBatch batch,
      RefundBatchItem item,
      UUID orderCancellationId,
      List<UUID> refundIds,
      long totalRefundedAmount,
      long gatewayRefundFeeTotalAmount,
      String feeConfigVersion,
      Instant completedAt,
      String correlationId,
      String causationId) {
    OrganizerOrderRefundCompletedPayload completedPayload =
        new OrganizerOrderRefundCompletedPayload(
            order.getId(),
            order.getEventId(),
            order.getOrgId(),
            order.getSessionId(),
            order.getStatus().name(),
            Order.RefundStatus.FULLY_REFUNDED.name(),
            orderCancellationId,
            refundIds,
            batch.getRefundRequestId(),
            batch.getId(),
            item.getReasonType(),
            SOURCE_ORGANIZER_REFUND,
            item.getTargetRefundAmount(),
            item.getPreviousRefundedAmount(),
            item.getRefundAmount(),
            totalRefundedAmount,
            order.getGatewayPaymentFeeAmount(),
            gatewayRefundFeeTotalAmount,
            feeConfigVersion,
            CURRENCY_VND,
            completedAt);
    orderEventProducer.publishOrganizerOrderRefundCompleted(
        completedPayload, correlationId, causationId);
  }

  private OrderCancelledPayload buildBuyerCancelledPayload(
      Order order,
      OrderCancellation cancellation,
      long totalSuccessful,
      RefundSucceededPayload refundSucceeded) {
    List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
    long platformFeeAmount = 0L;
    List<OrderCancelledPayload.Item> payloadItems = new ArrayList<>(items.size());
    for (OrderItem item : items) {
      platformFeeAmount += item.getPlatformFeeAmount();
      SeatType seatType = item.getSessionSeatId() == null ? SeatType.GA : SeatType.NUMBERED;
      payloadItems.add(
          new OrderCancelledPayload.Item(
              item.getId(), item.getTicketClassId(), seatType, item.getSessionSeatId()));
    }
    return new OrderCancelledPayload(
        order.getId(),
        order.getEventId(),
        order.getOrgId(),
        order.getSessionId(),
        order.getBuyerAccountId(),
        Order.Status.CANCELLED.name(),
        order.getRefundStatus().name(),
        REASON_BUYER_CANCELLED,
        true,
        order.getVoucherId(),
        order.getPaymentTransactionId(),
        cancellation.getId(),
        cancellation.getPaymentRefundId(),
        order.getPayableAmount(),
        cancellation.getRefundAmount(),
        totalSuccessful,
        cancellation.getRetainedAmount(),
        platformFeeAmount,
        order.getGatewayPaymentFeeAmount(),
        refundSucceeded.gatewayFeeAmount(),
        refundSucceeded.feeConfigVersion(),
        CURRENCY_VND,
        refundSucceeded.completedAt(),
        payloadItems);
  }

  private String resolveFeeConfigVersion(RefundBatch batch, Order order) {
    if (batch != null && hasText(batch.getFeeConfigVersion())) {
      return batch.getFeeConfigVersion();
    }
    if (order != null && hasText(order.getFeeConfigVersion())) {
      return order.getFeeConfigVersion();
    }
    return refundProperties.getDefaultFeeConfigVersion();
  }

  private static Order.RefundStatus resolveOrderRefundStatus(
      long totalSuccessful, long pendingAmount, long payableAmount) {
    if (pendingAmount > 0L) {
      return Order.RefundStatus.PENDING;
    }
    if (totalSuccessful <= 0L) {
      return Order.RefundStatus.NONE;
    }
    if (totalSuccessful >= payableAmount) {
      return Order.RefundStatus.FULLY_REFUNDED;
    }
    return Order.RefundStatus.PARTIALLY_REFUNDED;
  }

  private static boolean isCancellationReason(String reasonType) {
    return reasonType != null && CANCELLATION_REASON_TYPES.contains(reasonType);
  }

  private UUID resolveBatchId(String rawBatchId, UUID refundRequestId, UUID orderId) {
    UUID batchId = parseUuid(rawBatchId);
    if (batchId != null) {
      return batchId;
    }
    return refundBatchItemRepository
        .findByRefundRequestIdAndOrderId(refundRequestId, orderId)
        .map(RefundBatchItem::getRefundBatchId)
        .orElse(null);
  }

  private static UUID parseUuid(String raw) {
    return hasText(raw) ? UUID.fromString(raw) : null;
  }

  private static boolean hasText(String value) {
    return value != null && !value.isBlank();
  }

  private static RefundBatchItemResponse toItemResponse(RefundBatchItem item) {
    return new RefundBatchItemResponse(
        item.getId(),
        item.getRefundBatchId(),
        item.getRefundRequestId(),
        item.getOrderId(),
        item.getSessionId(),
        item.getReasonType(),
        item.getStatus(),
        item.getTargetRefundAmount(),
        item.getPreviousRefundedAmount(),
        item.getRefundAmount(),
        item.getCurrency(),
        item.getIdempotencyKey(),
        item.getPaymentRefundId(),
        item.getPaymentAttemptCount(),
        item.getManualRetryCount(),
        item.getNextRetryAt(),
        item.getProcessingStartedAt(),
        item.getSucceededAt(),
        item.getFailedAt(),
        item.getLastErrorCode(),
        item.getLastErrorMessage(),
        item.getActionRequiredReason(),
        item.getUpdatedAt());
  }
}
