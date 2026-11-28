package com.tickeasy.booking.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.model.dto.settlement.RefundFundingAvailablePayload;
import com.tickeasy.booking.service.RefundBatchService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class SettlementEventsConsumer {

  public static final String EVENT_TYPE_REFUND_FUNDING_AVAILABLE = "REFUND_FUNDING_AVAILABLE";

  private static final String CONSUMER_NAME = "booking.settlement-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final RefundBatchService refundBatchService;

  @KafkaListener(
      topics = KafkaTopics.SETTLEMENT_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:booking-service}")
  public void onSettlementEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_REFUND_FUNDING_AVAILABLE.equals(envelope.eventType())) {
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported REFUND_FUNDING_AVAILABLE version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleFundingAvailable);
  }

  private void handleFundingAvailable(EventEnvelope envelope) {
    RefundFundingAvailablePayload payload = readPayload(envelope);
    log.info(
        "Processing REFUND_FUNDING_AVAILABLE for batch {}, event_id: {}",
        payload.refundBatchId(),
        envelope.eventId());
    refundBatchService.handleFundingAvailable(
        payload, envelope.correlationId(), envelope.eventId().toString());
  }

  private RefundFundingAvailablePayload readPayload(EventEnvelope envelope) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          "REFUND_FUNDING_AVAILABLE " + envelope.eventId() + " has no payload");
    }
    RefundFundingAvailablePayload payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), RefundFundingAvailablePayload.class);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          "REFUND_FUNDING_AVAILABLE " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<RefundFundingAvailablePayload>> violations =
        validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<RefundFundingAvailablePayload> first = violations.iterator().next();
      throw new IllegalArgumentException(
          "REFUND_FUNDING_AVAILABLE "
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
