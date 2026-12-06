package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.service.EmailSender;
import com.tickeasy.notification.service.InvitationEmailTemplate;
import com.tickeasy.notification.service.OtpEmailTemplate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes account domain events from Kafka and sends OTP and organization invitation emails with
 * inbox deduplication.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AccountEventsConsumer {

  private static final String CONSUMER_NAME = "notification.account-events";
  private static final String EVENT_TYPE_EMAIL_OTP_REQUESTED = "EMAIL_OTP_REQUESTED";
  private static final String EVENT_TYPE_ORGANIZATION_INVITATION_SENT =
      "ORGANIZATION_INVITATION_SENT";

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final EmailSender emailSender;

  @KafkaListener(
      topics = KafkaTopics.ACCOUNT_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onAccountEvent(String message) {
    try {
      EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
      if (EVENT_TYPE_EMAIL_OTP_REQUESTED.equals(envelope.eventType())) {
        inboxService.processOnce(CONSUMER_NAME, envelope, this::handleEmailOtpRequested);
      } else if (EVENT_TYPE_ORGANIZATION_INVITATION_SENT.equals(envelope.eventType())) {
        inboxService.processOnce(CONSUMER_NAME, envelope, this::handleInvitationSent);
      } else {
        log.debug("Skipping unsupported account event type: {}", envelope.eventType());
      }
    } catch (Exception e) {
      log.error("Failed to process account event message: {}", e.getMessage(), e);
      throw new IllegalStateException("Error handling account event", e);
    }
  }

  private void handleEmailOtpRequested(EventEnvelope envelope) {
    JsonNode payload = envelope.payload();
    if (payload == null || payload.isNull()) {
      log.warn("Payload is missing for EMAIL_OTP_REQUESTED event: {}", envelope.eventId());
      return;
    }

    String email = payload.path("email").asText(null);
    String purpose = payload.path("purpose").asText("REGISTRATION");
    String otp = payload.path("otp").asText(null);
    int expiresInSeconds = payload.path("expiresInSeconds").asInt(600);

    if (email == null || otp == null) {
      log.warn("Missing email or otp in payload for event: {}", envelope.eventId());
      return;
    }

    log.info(
        "Processing EMAIL_OTP_REQUESTED for purpose: {}, event_id: {}",
        purpose,
        envelope.eventId());

    int expiryMinutes = Math.max(1, expiresInSeconds / 60);
    emailSender.sendOtpEmail(email, purpose, OtpEmailTemplate.render(purpose, otp, expiryMinutes));
  }

  private void handleInvitationSent(EventEnvelope envelope) {
    JsonNode payload = envelope.payload();
    if (payload == null || payload.isNull()) {
      log.warn("Payload is missing for ORGANIZATION_INVITATION_SENT event: {}", envelope.eventId());
      return;
    }

    String email = payload.path("email").asText(null);
    String invitationUrl = payload.path("invitationUrl").asText(null);
    if (email == null || invitationUrl == null) {
      log.warn("Missing email or invitationUrl in payload for event: {}", envelope.eventId());
      return;
    }

    InvitationEmailTemplate.Data data =
        new InvitationEmailTemplate.Data(
            email,
            payload.path("organizationName").asText("Tickeasy"),
            payload.path("inviterName").asText("Quản lý tổ chức"),
            payload.path("roleCode").asText(""),
            invitationUrl,
            payload.path("expiresAt").asText(""));

    log.info("Processing ORGANIZATION_INVITATION_SENT, event_id: {}", envelope.eventId());
    InvitationEmailTemplate.Rendered rendered = InvitationEmailTemplate.render(data);
    emailSender.sendHtmlEmail(email, rendered.subject(), rendered.text(), rendered.html());
  }
}
