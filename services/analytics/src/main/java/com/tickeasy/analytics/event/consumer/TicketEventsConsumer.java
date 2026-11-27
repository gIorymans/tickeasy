package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.model.dto.event.TicketCheckedInPayload;
import com.tickeasy.analytics.model.dto.event.TicketsIssuedPayload;
import com.tickeasy.analytics.service.CheckinStatsIngestionService;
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
public class TicketEventsConsumer {

  public static final String EVENT_TYPE_TICKETS_ISSUED = "TICKETS_ISSUED";
  public static final String EVENT_TYPE_TICKET_CHECKED_IN = "TICKET_CHECKED_IN";

  private static final String CONSUMER_NAME = "analytics.ticket-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final EnvelopePayloadReader payloadReader;
  private final CheckinStatsIngestionService checkinStatsIngestionService;

  @KafkaListener(
      topics = KafkaTopics.TICKET_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:analytics-service}")
  public void onTicketEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean ticketsIssued = EVENT_TYPE_TICKETS_ISSUED.equals(eventType);
    boolean ticketCheckedIn = EVENT_TYPE_TICKET_CHECKED_IN.equals(eventType);
    if (!ticketsIssued && !ticketCheckedIn) {
      log.debug("Skipping ticket event type: {}", eventType);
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
    if (ticketsIssued) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleTicketsIssued);
      return;
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleTicketCheckedIn);
  }

  private void handleTicketsIssued(EventEnvelope envelope) {
    TicketsIssuedPayload payload =
        payloadReader.readAndValidate(envelope, TicketsIssuedPayload.class);
    checkinStatsIngestionService.recordTicketsIssued(payload);
  }

  private void handleTicketCheckedIn(EventEnvelope envelope) {
    TicketCheckedInPayload payload =
        payloadReader.readAndValidate(envelope, TicketCheckedInPayload.class);
    checkinStatsIngestionService.recordTicketCheckedIn(payload);
  }
}
