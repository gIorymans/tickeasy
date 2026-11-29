package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.model.dto.event.OrganizerRefundApprovedPayload;
import com.tickeasy.analytics.model.dto.event.OrganizerRefundRejectedPayload;
import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Catalog refund request events (organizer-refund-request-flow.md).
 *
 * <p>An approved request maintains the settlement hold until the refund batch completes. A rejected
 * request releases its hold, returning the settlement to CALCULATED when no other hold remains
 * ACTIVE. Deduplicated per {@code event_id} by the inbox.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RefundRequestEventsConsumer {

  public static final String EVENT_TYPE_ORGANIZER_REFUND_APPROVED = "ORGANIZER_REFUND_APPROVED";
  public static final String EVENT_TYPE_ORGANIZER_REFUND_REJECTED = "ORGANIZER_REFUND_REJECTED";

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
    String eventType = envelope.eventType();
    if (!EVENT_TYPE_ORGANIZER_REFUND_APPROVED.equals(eventType)
        && !EVENT_TYPE_ORGANIZER_REFUND_REJECTED.equals(eventType)) {
      log.debug("Skipping refund request event type without settlement action: {}", eventType);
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
    if (EVENT_TYPE_ORGANIZER_REFUND_APPROVED.equals(eventType)) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrganizerRefundApproved);
    } else if (EVENT_TYPE_ORGANIZER_REFUND_REJECTED.equals(eventType)) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrganizerRefundRejected);
    }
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

  private void handleOrganizerRefundRejected(EventEnvelope envelope) {
    OrganizerRefundRejectedPayload payload =
        payloadReader.readAndValidate(envelope, OrganizerRefundRejectedPayload.class);
    UUID refundRequestId = UUID.fromString(payload.refundRequestId());
    SettlementHoldService.ReleasedHold released =
        settlementHoldService.releaseRefundHold(refundRequestId);
    if (!released.released()) {
      // The event had no settlement when the request was submitted, so no hold was placed.
      log.info(
          "No settlement hold for rejected refund request {}, event_id: {}",
          refundRequestId,
          envelope.eventId());
      return;
    }
    log.info(
        "Released hold of rejected refund request {} on settlement {} (now {}), event_id: {}",
        refundRequestId,
        released.settlementId(),
        released.settlementStatus(),
        envelope.eventId());
  }
}
