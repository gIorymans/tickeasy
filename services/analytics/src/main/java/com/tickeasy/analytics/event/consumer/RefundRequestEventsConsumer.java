package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.model.dto.event.OrganizerRefundApprovedPayload;
import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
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

  private static final String CONSUMER_NAME = "analytics.refund-request-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final EnvelopePayloadReader payloadReader;
  private final SettlementHoldService settlementHoldService;

  @KafkaListener(
      topics =
          "#{'${tickeasy.analytics.kafka.refund-request-topics:"
              + "event-lifecycle-events,refund-request-events}'.split(',')}",
      groupId =
          "${tickeasy.analytics.kafka.refund-request-group-id:"
              + "${spring.kafka.consumer.group-id:analytics-service}-refund-requests}")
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
    OrganizerRefundApprovedPayload payload =
        payloadReader.readAndValidate(envelope, OrganizerRefundApprovedPayload.class);
    UUID orgId = UUID.fromString(payload.orgId());
    UUID eventId = UUID.fromString(payload.catalogEventId());
    UUID refundRequestId = UUID.fromString(payload.refundRequestId());
    log.info(
        "Maintaining settlement hold for ORGANIZER_REFUND_APPROVED request {} on event {}",
        refundRequestId,
        eventId);
    settlementHoldService.placeRefundHold(orgId, eventId, refundRequestId);
  }
}
