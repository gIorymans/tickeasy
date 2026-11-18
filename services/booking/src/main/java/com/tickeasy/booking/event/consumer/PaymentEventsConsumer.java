package com.tickeasy.booking.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentFailedPayload;
import com.tickeasy.booking.model.dto.payment.PaymentSucceededPayload;
import com.tickeasy.booking.service.OrderPaymentService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Payment results and settles or cancels the order, deduplicated per {@code event_id} by
 * the inbox. A failed payment asks Payment first whether another transaction of the order is still
 * pending or paid; that call runs before the inbox transaction so no database connection waits on
 * it.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentEventsConsumer {

  public static final String EVENT_TYPE_PAYMENT_SUCCEEDED = "PAYMENT_SUCCEEDED";
  public static final String EVENT_TYPE_PAYMENT_FAILED = "PAYMENT_FAILED";

  private static final String CONSUMER_NAME = "booking.payment-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final OrderPaymentService orderPaymentService;
  private final PaymentSessionAdapter paymentSessionAdapter;

  @KafkaListener(
      topics = KafkaTopics.PAYMENT_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:booking-service}")
  public void onPaymentEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean supported =
        EVENT_TYPE_PAYMENT_SUCCEEDED.equals(eventType)
            || EVENT_TYPE_PAYMENT_FAILED.equals(eventType);
    if (!supported) {
      log.debug("Skipping unsupported payment event type: {}", eventType);
      return;
    }
    // Schema and version errors are thrown so the error handler retries, then parks the message
    // in the DLT with its event_id unchanged.
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported "
              + eventType
              + " version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }

    if (EVENT_TYPE_PAYMENT_SUCCEEDED.equals(eventType)) {
      PaymentSucceededPayload payload = readPayload(envelope, PaymentSucceededPayload.class);
      log.info(
          "Processing PAYMENT_SUCCEEDED of order {}, event_id: {}",
          payload.orderId(),
          envelope.eventId());
      inboxService.processOnce(
          CONSUMER_NAME,
          envelope,
          received -> orderPaymentService.handlePaymentSucceeded(payload, received));
      return;
    }

    PaymentFailedPayload payload = readPayload(envelope, PaymentFailedPayload.class);
    log.info(
        "Processing PAYMENT_FAILED of order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    // BOOKING_PAYMENT_UNAVAILABLE propagates so the message is retried.
    OrderPaymentStatus paymentStatus =
        paymentSessionAdapter.getOrderPaymentStatus(UUID.fromString(payload.orderId()));
    inboxService.processOnce(
        CONSUMER_NAME,
        envelope,
        received -> orderPaymentService.handlePaymentFailed(payload, received, paymentStatus));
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
}
