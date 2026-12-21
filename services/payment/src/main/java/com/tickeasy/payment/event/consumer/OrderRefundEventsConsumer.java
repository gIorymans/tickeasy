package com.tickeasy.payment.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.payment.event.producer.PaymentEventProducer;
import com.tickeasy.payment.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.payment.service.PaymentRefundService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderRefundEventsConsumer {

  public static final String EVENT_TYPE_ORDER_REFUND_REQUESTED = "ORDER_REFUND_REQUESTED";
  public static final String EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED = "ORDER_AUTO_REFUND_REQUESTED";

  private static final String CONSUMER_NAME = "payment.order-refund-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final PaymentRefundService paymentRefundService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:payment-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    if (!EVENT_TYPE_ORDER_REFUND_REQUESTED.equals(eventType)
        && !EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED.equals(eventType)) {
      log.debug("Skipping unrelated order event type: {}", eventType);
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

    AtomicReference<UUID> refundToExecute = new AtomicReference<>();
    boolean processed;
    if (EVENT_TYPE_ORDER_AUTO_REFUND_REQUESTED.equals(eventType)) {
      OrderAutoRefundRequestedPayload payload =
          readPayload(envelope, OrderAutoRefundRequestedPayload.class);
      processed =
          inboxService.processOnce(
              CONSUMER_NAME,
              envelope,
              received ->
                  refundToExecute.set(paymentRefundService.prepareLatePaymentRefund(payload)));
    } else {
      OrderRefundRequestedPayload payload = readRefundRequestedPayload(envelope);
      processed =
          inboxService.processOnce(
              CONSUMER_NAME,
              envelope,
              received ->
                  refundToExecute.set(
                      paymentRefundService.prepareRefundRequest(payload, received)));
    }

    if (processed && refundToExecute.get() != null) {
      String causationId = envelope.eventId() != null ? envelope.eventId().toString() : null;
      paymentRefundService.executeRefundAttempt(
          refundToExecute.get(), envelope.correlationId(), causationId);
    }
  }

  private <T> T readPayload(EventEnvelope envelope, Class<T> type) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          envelope.eventType() + " " + envelope.eventId() + " has no payload");
    }
    T payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), type);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          envelope.eventType() + " " + envelope.eventId() + " payload is not readable", e);
    }

    Set<ConstraintViolation<T>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<T> first = violations.iterator().next();
      throw new IllegalArgumentException(
          envelope.eventType()
              + " "
              + envelope.eventId()
              + " payload is invalid at "
              + first.getPropertyPath()
              + " ("
              + violations.size()
              + " violations)");
    }
    return payload;
  }

  private OrderRefundRequestedPayload readRefundRequestedPayload(EventEnvelope envelope) {
    OrderRefundRequestedPayload payload = readPayload(envelope, OrderRefundRequestedPayload.class);
    if (PaymentEventProducer.SOURCE_TYPE_BUYER_CANCELLATION.equals(payload.sourceType())
        && isBlank(payload.orderCancellationId())) {
      throw new IllegalArgumentException(
          envelope.eventType()
              + " "
              + envelope.eventId()
              + " requires orderCancellationId for BUYER_CANCELLATION");
    }
    if (PaymentEventProducer.SOURCE_TYPE_ORGANIZER_REFUND.equals(payload.sourceType())
        && (isBlank(payload.refundRequestId()) || isBlank(payload.refundBatchId()))) {
      throw new IllegalArgumentException(
          envelope.eventType()
              + " "
              + envelope.eventId()
              + " requires refundRequestId and refundBatchId for ORGANIZER_REFUND");
    }
    return payload;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
