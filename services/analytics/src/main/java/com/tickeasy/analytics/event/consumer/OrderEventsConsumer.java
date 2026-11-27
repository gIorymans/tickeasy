package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import com.tickeasy.analytics.model.dto.event.OrganizerOrderRefundCompletedPayload;
import com.tickeasy.analytics.service.FinancialFactService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventsConsumer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";
  public static final String EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED =
      "ORGANIZER_ORDER_REFUND_COMPLETED";

  private static final String CONSUMER_NAME = "analytics.order-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final EnvelopePayloadReader payloadReader;
  private final FinancialFactService financialFactService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:analytics-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean orderPaid = EVENT_TYPE_ORDER_PAID.equals(eventType);
    boolean orderCancelled = EVENT_TYPE_ORDER_CANCELLED.equals(eventType);
    boolean organizerRefundCompleted =
        EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED.equals(eventType);
    if (!orderPaid && !orderCancelled && !organizerRefundCompleted) {
      log.debug("Skipping order event type without financial fact: {}", eventType);
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported "
              + eventType
              + " version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    if (orderPaid) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderPaid);
      return;
    }
    if (orderCancelled) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderCancelled);
      return;
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrganizerOrderRefundCompleted);
  }

  private void handleOrderPaid(EventEnvelope envelope) {
    OrderPaidPayload payload = payloadReader.readAndValidate(envelope, OrderPaidPayload.class);
    log.info(
        "Processing ORDER_PAID of order {}, event_id: {}", payload.orderId(), envelope.eventId());
    financialFactService.recordOrderPaid(payload, envelope.eventId());
  }

  private void handleOrderCancelled(EventEnvelope envelope) {
    OrderCancelledPayload payload =
        payloadReader.readAndValidate(envelope, OrderCancelledPayload.class);
    log.info(
        "Processing ORDER_CANCELLED of order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    financialFactService.recordOrderCancelled(payload, envelope.eventId());
  }

  private void handleOrganizerOrderRefundCompleted(EventEnvelope envelope) {
    OrganizerOrderRefundCompletedPayload payload =
        payloadReader.readAndValidate(envelope, OrganizerOrderRefundCompletedPayload.class);
    log.info(
        "Processing ORGANIZER_ORDER_REFUND_COMPLETED of order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    financialFactService.recordOrganizerOrderRefundCompleted(payload, envelope.eventId());
  }
}
