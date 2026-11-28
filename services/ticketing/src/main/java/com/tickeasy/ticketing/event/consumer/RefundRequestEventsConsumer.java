package com.tickeasy.ticketing.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.ticketing.model.dto.event.OrganizerRefundApprovedEventPayload;
import com.tickeasy.ticketing.service.TicketCancellationService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RefundRequestEventsConsumer {

  public static final String EVENT_TYPE_ORGANIZER_REFUND_APPROVED = "ORGANIZER_REFUND_APPROVED";

  private static final String CONSUMER_NAME = "ticketing.refund-request-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final TicketCancellationService ticketCancellationService;

  @KafkaListener(
      topics =
          "#{'${tickeasy.ticketing.kafka.refund-request-topics:"
              + "event-lifecycle-events,refund-request-events}'.split(',')}",
      groupId =
          "${tickeasy.ticketing.kafka.refund-request-group-id:"
              + "${spring.kafka.consumer.group-id:ticketing-service}-refund-requests}")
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
    OrganizerRefundApprovedEventPayload payload = readPayload(envelope);
    UUID eventId = UUID.fromString(payload.catalogEventId());
    List<UUID> sessionIds = payload.sessionIds().stream().map(UUID::fromString).toList();
    log.info(
        "Processing ORGANIZER_REFUND_APPROVED {} for event {} ({})",
        payload.refundRequestId(),
        eventId,
        payload.reasonType());
    ticketCancellationService.voidUnusedTicketsForCancelledSessions(
        eventId, sessionIds, payload.reasonType());
  }

  private OrganizerRefundApprovedEventPayload readPayload(EventEnvelope envelope) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          "ORGANIZER_REFUND_APPROVED " + envelope.eventId() + " has no payload");
    }
    OrganizerRefundApprovedEventPayload payload;
    try {
      payload =
          objectMapper.treeToValue(envelope.payload(), OrganizerRefundApprovedEventPayload.class);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          "ORGANIZER_REFUND_APPROVED " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<OrganizerRefundApprovedEventPayload>> violations =
        validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<OrganizerRefundApprovedEventPayload> first = violations.iterator().next();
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
