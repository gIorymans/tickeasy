package com.tickeasy.booking.event.producer;

import com.tickeasy.booking.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
import com.tickeasy.booking.model.dto.event.OrderPaidPayload;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Writes order events to the outbox in the caller's transaction, so each one commits atomically
 * with the order status change. Topic {@code order-events}, Kafka key the order id.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventProducer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";
  public static final String EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED = "ORDER_AUTO_REFUND_REQUESTED";

  private static final String AGGREGATE_TYPE = "ORDER";
  private static final int EVENT_VERSION = 1;

  private final OutboxWriter outboxWriter;

  /**
   * @param causationId {@code event_id} of the PAYMENT_SUCCEEDED that paid the order
   */
  public UUID publishPaid(OrderPaidPayload payload, String correlationId, String causationId) {
    return write(payload.orderId(), EVENT_TYPE_ORDER_PAID, payload, correlationId, causationId);
  }

  /**
   * @param causationId {@code event_id} of the PAYMENT_FAILED behind the cancellation, null when
   *     the expiry worker cancelled the order
   */
  public UUID publishCancelled(
      OrderCancelledPayload payload, String correlationId, String causationId) {
    return write(
        payload.orderId(), EVENT_TYPE_ORDER_CANCELLED, payload, correlationId, causationId);
  }

  /**
   * @param causationId {@code event_id} of the late PAYMENT_SUCCEEDED
   */
  public UUID publishAutoRefundRequested(
      OrderAutoRefundRequestedPayload payload, String correlationId, String causationId) {
    return write(
        payload.orderId(),
        EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED,
        payload,
        correlationId,
        causationId);
  }

  private UUID write(
      UUID orderId, String eventType, Object payload, String correlationId, String causationId) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.ORDER_TOPIC)
            .aggregateType(AGGREGATE_TYPE)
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
}
