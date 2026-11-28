package com.tickeasy.booking.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentFailedPayload;
import com.tickeasy.booking.model.dto.payment.PaymentSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundFailedPayload;
import com.tickeasy.booking.model.dto.payment.RefundRetryScheduledPayload;
import com.tickeasy.booking.model.dto.payment.RefundStatusUnknownPayload;
import com.tickeasy.booking.model.dto.payment.RefundSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundSupersededPayload;
import com.tickeasy.booking.service.OrderPaymentService;
import com.tickeasy.booking.service.RefundBatchService;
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

@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentEventsConsumer {

  public static final String EVENT_TYPE_PAYMENT_SUCCEEDED = "PAYMENT_SUCCEEDED";
  public static final String EVENT_TYPE_PAYMENT_FAILED = "PAYMENT_FAILED";
  public static final String EVENT_TYPE_REFUND_SUCCEEDED = "REFUND_SUCCEEDED";
  public static final String EVENT_TYPE_REFUND_FAILED = "REFUND_FAILED";
  public static final String EVENT_TYPE_REFUND_RETRY_SCHEDULED = "REFUND_RETRY_SCHEDULED";
  public static final String EVENT_TYPE_REFUND_STATUS_UNKNOWN = "REFUND_STATUS_UNKNOWN";
  public static final String EVENT_TYPE_REFUND_SUPERSEDED = "REFUND_SUPERSEDED";

  private static final String CONSUMER_NAME = "booking.payment-events";
  private static final int SUPPORTED_VERSION = 1;
  private static final Set<String> SUPPORTED_EVENTS =
      Set.of(
          EVENT_TYPE_PAYMENT_SUCCEEDED,
          EVENT_TYPE_PAYMENT_FAILED,
          EVENT_TYPE_REFUND_SUCCEEDED,
          EVENT_TYPE_REFUND_FAILED,
          EVENT_TYPE_REFUND_RETRY_SCHEDULED,
          EVENT_TYPE_REFUND_STATUS_UNKNOWN,
          EVENT_TYPE_REFUND_SUPERSEDED);

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final OrderPaymentService orderPaymentService;
  private final PaymentSessionAdapter paymentSessionAdapter;
  private final RefundBatchService refundBatchService;

  @KafkaListener(
      topics = KafkaTopics.PAYMENT_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:booking-service}")
  public void onPaymentEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    if (!SUPPORTED_EVENTS.contains(eventType)) {
      log.debug("Skipping unsupported payment event type: {}", eventType);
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

    switch (eventType) {
      case EVENT_TYPE_PAYMENT_SUCCEEDED -> {
        PaymentSucceededPayload payload = readPayload(envelope, PaymentSucceededPayload.class);
        log.info(
            "Processing PAYMENT_SUCCEEDED of order {}, event_id: {}",
            payload.orderId(),
            envelope.eventId());
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> orderPaymentService.handlePaymentSucceeded(payload, received));
      }
      case EVENT_TYPE_PAYMENT_FAILED -> {
        PaymentFailedPayload payload = readPayload(envelope, PaymentFailedPayload.class);
        log.info(
            "Processing PAYMENT_FAILED of order {}, event_id: {}",
            payload.orderId(),
            envelope.eventId());
        OrderPaymentStatus paymentStatus =
            paymentSessionAdapter.getOrderPaymentStatus(UUID.fromString(payload.orderId()));
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> orderPaymentService.handlePaymentFailed(payload, received, paymentStatus));
      }
      case EVENT_TYPE_REFUND_SUCCEEDED -> {
        RefundSucceededPayload payload = readPayload(envelope, RefundSucceededPayload.class);
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> refundBatchService.handleRefundSucceeded(payload, received));
      }
      case EVENT_TYPE_REFUND_FAILED -> {
        RefundFailedPayload payload = readPayload(envelope, RefundFailedPayload.class);
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> refundBatchService.handleRefundFailed(payload, received));
      }
      case EVENT_TYPE_REFUND_RETRY_SCHEDULED -> {
        RefundRetryScheduledPayload payload =
            readPayload(envelope, RefundRetryScheduledPayload.class);
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> refundBatchService.handleRefundRetryScheduled(payload, received));
      }
      case EVENT_TYPE_REFUND_STATUS_UNKNOWN -> {
        RefundStatusUnknownPayload payload =
            readPayload(envelope, RefundStatusUnknownPayload.class);
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> refundBatchService.handleRefundStatusUnknown(payload, received));
      }
      case EVENT_TYPE_REFUND_SUPERSEDED -> {
        RefundSupersededPayload payload = readPayload(envelope, RefundSupersededPayload.class);
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            received -> refundBatchService.handleRefundSuperseded(payload, received));
      }
      default -> log.debug("Skipping unsupported payment event type: {}", eventType);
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
}
