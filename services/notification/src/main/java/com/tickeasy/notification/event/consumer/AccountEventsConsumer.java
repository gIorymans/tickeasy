package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.service.EmailSender;
import com.tickeasy.notification.service.InvitationEmailTemplate;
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
    String subject = resolveSubject(purpose);
    String body = resolveBody(purpose, otp, expiryMinutes);

    emailSender.sendOtpEmail(email, purpose, subject, body);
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

  private String resolveSubject(String purpose) {
    return switch (purpose) {
      case "REGISTRATION" -> "[Tickeasy] Mã xác thực đăng ký tài khoản";
      case "PASSWORD_RESET" -> "[Tickeasy] Mã xác thực đặt lại mật khẩu";
      case "STEP_UP" -> "[Tickeasy] Mã xác thực bảo mật tài khoản";
      case "REPRESENTATIVE_TRANSFER" -> "[Tickeasy] Mã xác thực chuyển người đại diện tổ chức";
      default -> "[Tickeasy] Mã xác thực OTP";
    };
  }

  private String resolveBody(String purpose, String otp, int expiryMinutes) {
    String purposeDescription =
        switch (purpose) {
          case "REGISTRATION" -> "đăng ký tài khoản Tickeasy";
          case "PASSWORD_RESET" -> "đặt lại mật khẩu Tickeasy";
          case "STEP_UP" -> "thao tác bảo mật trên Tickeasy";
          case "REPRESENTATIVE_TRANSFER" -> "chuyển người đại diện tổ chức trên Tickeasy";
          default -> "xác thực tài khoản";
        };

    return String.format(
        "Xin chào,\n\n"
            + "Mã xác thực %s của bạn là: %s.\n"
            + "Mã có hiệu lực trong %d phút. Vui lòng không chia sẻ mã này với bất kỳ ai.\n\n"
            + "Trân trọng,\n"
            + "Đội ngũ Tickeasy.",
        purposeDescription, otp, expiryMinutes);
  }
}
