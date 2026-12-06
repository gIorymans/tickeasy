package com.tickeasy.notification.event.consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.service.EmailContent;
import com.tickeasy.notification.service.EmailSender;
import java.time.Instant;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AccountEventsConsumerTest {

  private static class FakeInboxService implements InboxService {
    private boolean duplicate = false;
    private boolean shouldThrowOnExecute = false;
    private int processOnceCallCount = 0;

    @Override
    public boolean processOnce(
        String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler) {
      processOnceCallCount++;
      if (duplicate) {
        return false;
      }
      if (shouldThrowOnExecute) {
        throw new IllegalStateException("Simulated processing failure");
      }
      handler.accept(envelope);
      return true;
    }

    @Override
    public boolean markProcessed(String consumer, UUID eventId, String eventType) {
      return !duplicate;
    }
  }

  private static class FakeEmailSender implements EmailSender {
    private String lastTo;
    private String lastPurpose;
    private String lastSubject;
    private String lastBody;
    private String lastHtml;
    private int sendOtpCallCount = 0;

    @Override
    public void sendEmail(String to, String subject, String body) {
      this.lastTo = to;
      this.lastSubject = subject;
      this.lastBody = body;
    }

    @Override
    public void sendOtpEmail(String to, String purpose, EmailContent content) {
      this.sendOtpCallCount++;
      this.lastTo = to;
      this.lastPurpose = purpose;
      this.lastSubject = content.subject();
      this.lastBody = content.text();
      this.lastHtml = content.html();
    }
  }

  private ObjectMapper objectMapper;
  private FakeInboxService fakeInboxService;
  private FakeEmailSender fakeEmailSender;
  private AccountEventsConsumer consumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().findAndAddModules().build();
    fakeInboxService = new FakeInboxService();
    fakeEmailSender = new FakeEmailSender();
    consumer = new AccountEventsConsumer(objectMapper, fakeInboxService, fakeEmailSender);
  }

  @Test
  void onAccountEvent_processesEmailOtpRequested_andDispatchesEmail() {
    UUID eventId = UUID.randomUUID();
    String message =
        """
        {
          "event_id": "%s",
          "event_type": "EMAIL_OTP_REQUESTED",
          "event_version": 1,
          "occurred_at": "%s",
          "producer": "identity-service",
          "payload": {
            "email": "test@example.com",
            "purpose": "REGISTRATION",
            "otp": "456789",
            "expiresInSeconds": 600
          }
        }
        """
            .formatted(eventId, Instant.now());

    consumer.onAccountEvent(message);

    assertThat(fakeInboxService.processOnceCallCount).isEqualTo(1);
    assertThat(fakeEmailSender.sendOtpCallCount).isEqualTo(1);
    assertThat(fakeEmailSender.lastTo).isEqualTo("test@example.com");
    assertThat(fakeEmailSender.lastPurpose).isEqualTo("REGISTRATION");
    assertThat(fakeEmailSender.lastSubject).contains("đăng ký tài khoản");
    assertThat(fakeEmailSender.lastBody).contains("456789").contains("10 phút");
    assertThat(fakeEmailSender.lastHtml)
        .startsWith("<!DOCTYPE html>")
        .contains("456789")
        .contains("10 phút")
        .contains("Tickeasy");
  }

  @Test
  void onAccountEvent_ignoresNonOtpEvent() {
    UUID eventId = UUID.randomUUID();
    String message =
        """
        {
          "event_id": "%s",
          "event_type": "ACCOUNT_DELETED",
          "event_version": 1,
          "occurred_at": "%s",
          "producer": "identity-service",
          "payload": {
            "accountId": "%s"
          }
        }
        """
            .formatted(eventId, Instant.now(), UUID.randomUUID());

    consumer.onAccountEvent(message);

    assertThat(fakeInboxService.processOnceCallCount).isZero();
    assertThat(fakeEmailSender.sendOtpCallCount).isZero();
  }

  @Test
  void onAccountEvent_whenInboxDuplicate_doesNotSendEmailAgain() {
    fakeInboxService.duplicate = true;

    UUID eventId = UUID.randomUUID();
    String message =
        """
        {
          "event_id": "%s",
          "event_type": "EMAIL_OTP_REQUESTED",
          "event_version": 1,
          "occurred_at": "%s",
          "producer": "identity-service",
          "payload": {
            "email": "duplicate@example.com",
            "purpose": "PASSWORD_RESET",
            "otp": "999888",
            "expiresInSeconds": 300
          }
        }
        """
            .formatted(eventId, Instant.now());

    consumer.onAccountEvent(message);

    assertThat(fakeInboxService.processOnceCallCount).isEqualTo(1);
    assertThat(fakeEmailSender.sendOtpCallCount).isZero();
  }

  @Test
  void onAccountEvent_whenHandlerThrows_propagatesException() {
    fakeInboxService.shouldThrowOnExecute = true;

    UUID eventId = UUID.randomUUID();
    String message =
        """
        {
          "event_id": "%s",
          "event_type": "EMAIL_OTP_REQUESTED",
          "event_version": 1,
          "occurred_at": "%s",
          "producer": "identity-service",
          "payload": {
            "email": "error@example.com",
            "purpose": "REGISTRATION",
            "otp": "111222",
            "expiresInSeconds": 600
          }
        }
        """
            .formatted(eventId, Instant.now());

    assertThatThrownBy(() -> consumer.onAccountEvent(message))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("Error handling account event");
  }
}
