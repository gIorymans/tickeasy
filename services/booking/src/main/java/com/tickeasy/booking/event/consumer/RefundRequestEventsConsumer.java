package com.tickeasy.booking.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.model.dto.catalog.OrganizerRefundApprovedPayload;
import com.tickeasy.booking.service.RefundBatchService;
import com.tickeasy.common.event.EventEnvelope;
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
public class RefundRequestEventsConsumer {

  public static final String EVENT_TYPE_ORGANIZER_REFUND_APPROVED = "ORGANIZER_REFUND_APPROVED";

  private static final String CONSUMER_NAME = "booking.refund-request-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final RefundBatchService refundBatchService;

  @KafkaListener(
      topics =
          "#{'${tickeasy.booking.kafka.refund-request-topics:"
              + "event-lifecycle-events,refund-request-events}'.split(',')}",
      groupId =
          "${tickeasy.booking.kafka.refund-request-group-id:"
              + "${spring.kafka.consumer.group-id:booking-service}-refund-requests}")
  public void onRefundRequestEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_ORGANIZER_REFUND_APPROVED.equals(envelope.eventType())) {
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported ORGANIZER_REFUND_APPROVED version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrganizerRefundApproved);
  }

  private void handleOrganizerRefundApproved(EventEnvelope envelope) {
    OrganizerRefundApprovedPayload payload = readPayload(envelope);
    log.info(
        "Preparing refund batch for ORGANIZER_REFUND_APPROVED {}, event_id: {}",
        payload.refundRequestId(),
        envelope.eventId());
    refundBatchService.prepareBatch(
        payload, envelope.correlationId(), envelope.eventId().toString());
  }

  private OrganizerRefundApprovedPayload readPayload(EventEnvelope envelope) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          "ORGANIZER_REFUND_APPROVED " + envelope.eventId() + " has no payload");
    }
    OrganizerRefundApprovedPayload payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), OrganizerRefundApprovedPayload.class);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          "ORGANIZER_REFUND_APPROVED " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<OrganizerRefundApprovedPayload>> violations =
        validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<OrganizerRefundApprovedPayload> first = violations.iterator().next();
      throw new IllegalArgumentException(
          "ORGANIZER_REFUND_APPROVED "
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
