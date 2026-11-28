package com.tickeasy.booking.event.producer;

import com.tickeasy.booking.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
import com.tickeasy.booking.model.dto.event.OrderPaidPayload;
import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.booking.model.dto.event.OrganizerOrderRefundCompletedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchActionRequiredPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchCompletedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchPreparedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchProcessingStartedPayload;
import com.tickeasy.booking.model.dto.event.RefundBatchRetryStartedPayload;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventProducer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";
  public static final String EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED = "ORDER_AUTO_REFUND_REQUESTED";
  public static final String EVENT_TYPE_ORDER_REFUND_REQUESTED = "ORDER_REFUND_REQUESTED";
  public static final String EVENT_TYPE_REFUND_BATCH_PREPARED = "REFUND_BATCH_PREPARED";
  public static final String EVENT_TYPE_REFUND_BATCH_PROCESSING_STARTED =
      "REFUND_BATCH_PROCESSING_STARTED";
  public static final String EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED =
      "ORGANIZER_ORDER_REFUND_COMPLETED";
  public static final String EVENT_TYPE_REFUND_BATCH_ACTION_REQUIRED =
      "REFUND_BATCH_ACTION_REQUIRED";
  public static final String EVENT_TYPE_REFUND_BATCH_COMPLETED = "REFUND_BATCH_COMPLETED";
  public static final String EVENT_TYPE_REFUND_BATCH_RETRY_STARTED = "REFUND_BATCH_RETRY_STARTED";

  private static final String AGGREGATE_TYPE_ORDER = "ORDER";
  private static final String AGGREGATE_TYPE_REFUND_BATCH = "REFUND_BATCH";
  private static final int EVENT_VERSION = 1;

  private final OutboxWriter outboxWriter;

  public UUID publishPaid(OrderPaidPayload payload, String correlationId, String causationId) {
    return writeOrderEvent(
        payload.orderId(), EVENT_TYPE_ORDER_PAID, payload, correlationId, causationId);
  }

  public UUID publishCancelled(
      OrderCancelledPayload payload, String correlationId, String causationId) {
    return writeOrderEvent(
        payload.orderId(), EVENT_TYPE_ORDER_CANCELLED, payload, correlationId, causationId);
  }

  public UUID publishAutoRefundRequested(
      OrderAutoRefundRequestedPayload payload, String correlationId, String causationId) {
    return writeOrderEvent(
        payload.orderId(),
        EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishOrderRefundRequested(
      OrderRefundRequestedPayload payload, String correlationId, String causationId) {
    return writeOrderEvent(
        payload.orderId(), EVENT_TYPE_ORDER_REFUND_REQUESTED, payload, correlationId, causationId);
  }

  public UUID publishOrganizerOrderRefundCompleted(
      OrganizerOrderRefundCompletedPayload payload, String correlationId, String causationId) {
    return writeOrderEvent(
        payload.orderId(),
        EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundBatchPrepared(
      RefundBatchPreparedPayload payload, String correlationId, String causationId) {
    return writeBatchEvent(
        payload.refundRequestId(),
        EVENT_TYPE_REFUND_BATCH_PREPARED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundBatchProcessingStarted(
      RefundBatchProcessingStartedPayload payload, String correlationId, String causationId) {
    return writeBatchEvent(
        payload.refundRequestId(),
        EVENT_TYPE_REFUND_BATCH_PROCESSING_STARTED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundBatchActionRequired(
      RefundBatchActionRequiredPayload payload, String correlationId, String causationId) {
    return writeBatchEvent(
        payload.refundRequestId(),
        EVENT_TYPE_REFUND_BATCH_ACTION_REQUIRED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundBatchCompleted(
      RefundBatchCompletedPayload payload, String correlationId, String causationId) {
    return writeBatchEvent(
        payload.refundRequestId(),
        EVENT_TYPE_REFUND_BATCH_COMPLETED,
        payload,
        correlationId,
        causationId);
  }

  public UUID publishRefundBatchRetryStarted(
      RefundBatchRetryStartedPayload payload, String correlationId, String causationId) {
    return writeBatchEvent(
        payload.refundRequestId(),
        EVENT_TYPE_REFUND_BATCH_RETRY_STARTED,
        payload,
        correlationId,
        causationId);
  }

  private UUID writeOrderEvent(
      UUID orderId, String eventType, Object payload, String correlationId, String causationId) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.ORDER_TOPIC)
            .aggregateType(AGGREGATE_TYPE_ORDER)
            .aggregateId(orderId.toString())
            .eventType(eventType)
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .correlationId(correlationId)
            .causationId(causationId)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info("Queued {} {} for order {}", eventType, eventId, orderId);
    return eventId;
  }

  private UUID writeBatchEvent(
      UUID refundRequestId,
      String eventType,
      Object payload,
      String correlationId,
      String causationId) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.ORDER_TOPIC)
            .aggregateType(AGGREGATE_TYPE_REFUND_BATCH)
            .aggregateId(refundRequestId.toString())
            .eventType(eventType)
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .correlationId(correlationId)
            .causationId(causationId)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info("Queued {} {} for refund request {}", eventType, eventId, refundRequestId);
    return eventId;
  }
}
