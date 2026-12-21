package com.tickeasy.payment.event.producer;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.payment.model.dto.event.PaymentFailedPayload;
import com.tickeasy.payment.model.dto.event.PaymentRefundedPayload;
import com.tickeasy.payment.model.dto.event.PaymentSucceededPayload;
import com.tickeasy.payment.model.dto.event.RefundFailedPayload;
import com.tickeasy.payment.model.dto.event.RefundRetryScheduledPayload;
import com.tickeasy.payment.model.dto.event.RefundStatusUnknownPayload;
import com.tickeasy.payment.model.dto.event.RefundSucceededPayload;
import com.tickeasy.payment.model.dto.event.RefundSupersededPayload;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.Refund;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Writes payment and refund domain events to the outbox in the caller's transaction, so events
 * commit atomically with the status change. Kafka key is the order id, as the contract requires;
 * that is why the order id is the aggregate id.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentEventProducer {

  public static final String EVENT_TYPE_PAYMENT_SUCCEEDED = "PAYMENT_SUCCEEDED";
  public static final String EVENT_TYPE_PAYMENT_FAILED = "PAYMENT_FAILED";
  public static final String EVENT_TYPE_PAYMENT_REFUNDED = "PAYMENT_REFUNDED";
  public static final String EVENT_TYPE_REFUND_SUCCEEDED = "REFUND_SUCCEEDED";
  public static final String EVENT_TYPE_REFUND_FAILED = "REFUND_FAILED";
  public static final String EVENT_TYPE_REFUND_RETRY_SCHEDULED = "REFUND_RETRY_SCHEDULED";
  public static final String EVENT_TYPE_REFUND_STATUS_UNKNOWN = "REFUND_STATUS_UNKNOWN";
  public static final String EVENT_TYPE_REFUND_SUPERSEDED = "REFUND_SUPERSEDED";

  public static final String SOURCE_TYPE_BUYER_CANCELLATION = "BUYER_CANCELLATION";
  public static final String SOURCE_TYPE_ORGANIZER_REFUND = "ORGANIZER_REFUND";

  private static final String AGGREGATE_TYPE = "ORDER";
  private static final int EVENT_VERSION = 1;
  private static final int MAX_ERROR_CODE_LENGTH = 100;
  private static final int MAX_ERROR_MESSAGE_LENGTH = 500;
  private static final int MAX_PROVIDER_STATUS_LENGTH = 100;

  private final OutboxWriter outboxWriter;

  public static String toContractSourceType(Refund.SourceType sourceType) {
    if (sourceType == null) {
      throw new IllegalArgumentException("Refund sourceType must not be null");
    }
    return switch (sourceType) {
      case BUYER_ORDER_CANCELLATION -> SOURCE_TYPE_BUYER_CANCELLATION;
      case ORGANIZER_CANCELLATION -> SOURCE_TYPE_ORGANIZER_REFUND;
      case LATE_PAYMENT_RECOVERY ->
          throw new IllegalArgumentException("Unsupported contract sourceType: " + sourceType);
    };
  }

  public static Refund.SourceType fromContractSourceType(String contractSourceType) {
    if (SOURCE_TYPE_BUYER_CANCELLATION.equals(contractSourceType)) {
      return Refund.SourceType.BUYER_ORDER_CANCELLATION;
    }
    if (SOURCE_TYPE_ORGANIZER_REFUND.equals(contractSourceType)) {
      return Refund.SourceType.ORGANIZER_CANCELLATION;
    }
    throw new IllegalArgumentException("Unsupported contract sourceType: " + contractSourceType);
  }

  public UUID publishSucceeded(PaymentTransaction transaction) {
    PaymentSucceededPayload payload =
        new PaymentSucceededPayload(
            transaction.getId(),
            transaction.getOrderId(),
            transaction.getBuyerAccountId(),
            transaction.getProvider().name(),
            transaction.getProviderTransId(),
            transaction.getAmount(),
            transaction.getGatewayFeeRateBp(),
            transaction.getGatewayFeeAmount(),
            transaction.getFeeConfigVersion(),
            transaction.getCurrency(),
            transaction.getPaidAt());
    return write(transaction, EVENT_TYPE_PAYMENT_SUCCEEDED, payload);
  }

  public UUID publishFailed(
      PaymentTransaction transaction, String providerResultCode, Instant failedAt) {
    PaymentFailedPayload payload =
        new PaymentFailedPayload(
            transaction.getId(),
            transaction.getOrderId(),
            transaction.getBuyerAccountId(),
            transaction.getProvider().name(),
            transaction.getStatus().name(),
            transaction.getProviderTransId(),
            providerResultCode,
            transaction.getFailureReason(),
            transaction.getAmount(),
            transaction.getCurrency(),
            failedAt);
    return write(transaction, EVENT_TYPE_PAYMENT_FAILED, payload);
  }

  public UUID publishRefundSucceeded(Refund refund, String correlationId, String causationId) {
    RefundSucceededPayload payload =
        new RefundSucceededPayload(
            refund.getId(),
            refund.getTransactionId(),
            refund.getOrderId(),
            refund.getOrgId(),
            refund.getSessionId(),
            refund.getOrderCancellationId(),
            refund.getRefundRequestId(),
            refund.getRefundBatchId(),
            toContractSourceType(refund.getSourceType()),
            refund.getReasonType(),
            refund.getProvider().name(),
            refund.getProviderRefundId(),
            refund.getRefundAmount(),
            refund.getGatewayFeeAmount(),
            refund.getFeeConfigVersion(),
            refund.getCurrency(),
            refund.getCompletedAt());
    return writeOrderEvent(
        refund.getOrderId(),
        refund.getId(),
        EVENT_TYPE_REFUND_SUCCEEDED,
        payload,
        correlationId,
        causationId);
  }

  /**
   * Reports a late payment refund that went through ({@code PAYMENT_REFUNDED}). Its other states
   * have no event: the REFUND_* contracts cover cancellation refunds only.
   */
  public UUID publishPaymentRefunded(
      Refund refund, UUID buyerAccountId, String correlationId, String causationId) {
    PaymentRefundedPayload payload =
        new PaymentRefundedPayload(
            refund.getId(),
            refund.getTransactionId(),
            refund.getOrderId(),
            buyerAccountId,
            refund.getSourceType().name(),
            refund.getReasonType(),
            refund.getProvider().name(),
            refund.getProviderRefundId(),
            refund.getRefundAmount(),
            refund.getGatewayFeeAmount(),
            refund.getFeeConfigVersion(),
            refund.getCurrency(),
            refund.getCompletedAt());
    return writeOrderEvent(
        refund.getOrderId(),
        refund.getId(),
        EVENT_TYPE_PAYMENT_REFUNDED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundFailed(
      Refund refund, Instant failedAt, String correlationId, String causationId) {
    if (isLatePayment(refund)) {
      return null;
    }
    return publishRefundFailedRaw(
        refund.getId(),
        refund.getTransactionId(),
        refund.getOrderId(),
        refund.getOrderCancellationId(),
        refund.getRefundRequestId(),
        refund.getRefundBatchId(),
        toContractSourceType(refund.getSourceType()),
        refund.getReasonType(),
        refund.getAttemptCount(),
        refund.getLastErrorCode(),
        refund.getLastErrorMessage(),
        failedAt,
        correlationId,
        causationId);
  }

  public UUID publishRefundFailedRaw(
      UUID refundId,
      UUID paymentTransactionId,
      UUID orderId,
      UUID orderCancellationId,
      UUID refundRequestId,
      UUID refundBatchId,
      String sourceType,
      String reasonType,
      int attemptCount,
      String errorCode,
      String errorMessage,
      Instant failedAt,
      String correlationId,
      String causationId) {
    RefundFailedPayload payload =
        new RefundFailedPayload(
            refundId,
            paymentTransactionId,
            orderId,
            orderCancellationId,
            refundRequestId,
            refundBatchId,
            sourceType,
            reasonType,
            Math.max(1, attemptCount),
            sanitizeRequired(errorCode, "REFUND_FAILED", MAX_ERROR_CODE_LENGTH),
            sanitizeRequired(errorMessage, "Refund execution failed", MAX_ERROR_MESSAGE_LENGTH),
            failedAt);
    return writeOrderEvent(
        orderId, refundId, EVENT_TYPE_REFUND_FAILED, payload, correlationId, causationId);
  }

  public UUID publishRefundRetryScheduled(Refund refund, String correlationId, String causationId) {
    if (isLatePayment(refund)) {
      return null;
    }
    RefundRetryScheduledPayload payload =
        new RefundRetryScheduledPayload(
            refund.getId(),
            refund.getTransactionId(),
            refund.getOrderId(),
            refund.getOrderCancellationId(),
            refund.getRefundRequestId(),
            refund.getRefundBatchId(),
            toContractSourceType(refund.getSourceType()),
            Math.max(1, refund.getAttemptCount()),
            refund.getNextRetryAt(),
            sanitizeRequired(
                refund.getLastErrorCode(), "REFUND_RETRY_SCHEDULED", MAX_ERROR_CODE_LENGTH),
            sanitizeRequired(
                refund.getLastErrorMessage(),
                "Temporary provider failure, retry scheduled",
                MAX_ERROR_MESSAGE_LENGTH));
    return writeOrderEvent(
        refund.getOrderId(),
        refund.getId(),
        EVENT_TYPE_REFUND_RETRY_SCHEDULED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundStatusUnknown(
      Refund refund, String providerStatus, String correlationId, String causationId) {
    if (isLatePayment(refund)) {
      return null;
    }
    RefundStatusUnknownPayload payload =
        new RefundStatusUnknownPayload(
            refund.getId(),
            refund.getTransactionId(),
            refund.getOrderId(),
            refund.getOrderCancellationId(),
            refund.getRefundRequestId(),
            refund.getRefundBatchId(),
            toContractSourceType(refund.getSourceType()),
            Math.max(1, refund.getAttemptCount()),
            refund.getNextRetryAt(),
            truncate(providerStatus, MAX_PROVIDER_STATUS_LENGTH),
            truncate(refund.getLastErrorMessage(), MAX_ERROR_MESSAGE_LENGTH));
    return writeOrderEvent(
        refund.getOrderId(),
        refund.getId(),
        EVENT_TYPE_REFUND_STATUS_UNKNOWN,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundSuperseded(
      Refund supersededRefund,
      UUID supersededByRefundId,
      UUID refundRequestId,
      Instant supersededAt,
      String correlationId,
      String causationId) {
    RefundSupersededPayload payload =
        new RefundSupersededPayload(
            supersededRefund.getId(),
            supersededRefund.getOrderId(),
            supersededRefund.getOrderCancellationId(),
            supersededByRefundId,
            refundRequestId,
            supersededAt);
    return writeOrderEvent(
        supersededRefund.getOrderId(),
        supersededRefund.getId(),
        EVENT_TYPE_REFUND_SUPERSEDED,
        payload,
        correlationId,
        causationId);
  }

  private static boolean isLatePayment(Refund refund) {
    return refund.getSourceType() == Refund.SourceType.LATE_PAYMENT_RECOVERY;
  }

  private UUID write(PaymentTransaction transaction, String eventType, Object payload) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.PAYMENT_TOPIC)
            .aggregateType(AGGREGATE_TYPE)
            .aggregateId(transaction.getOrderId().toString())
            .eventType(eventType)
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info(
        "Queued {} {} for payment transaction {} of order {}",
        eventType,
        eventId,
        transaction.getId(),
        transaction.getOrderId());
    return eventId;
  }

  private UUID writeOrderEvent(
      UUID orderId,
      UUID refundId,
      String eventType,
      Object payload,
      String correlationId,
      String causationId) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.PAYMENT_TOPIC)
            .aggregateType(AGGREGATE_TYPE)
            .aggregateId(orderId.toString())
            .eventType(eventType)
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .correlationId(correlationId)
            .causationId(causationId)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info("Queued {} {} for refund {} of order {}", eventType, eventId, refundId, orderId);
    return eventId;
  }

  private static String sanitizeRequired(String value, String fallback, int maxLength) {
    if (value == null || value.isBlank()) {
      return truncate(fallback, maxLength);
    }
    return truncate(value, maxLength);
  }

  private static String truncate(String value, int maxLength) {
    if (value == null || value.length() <= maxLength) {
      return value;
    }
    return value.substring(0, maxLength);
  }
}
