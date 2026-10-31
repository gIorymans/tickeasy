package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.service.impl.OutboxOtpEmailSender;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OutboxOtpEmailSenderTest {

  private static class FakeOutboxWriter implements OutboxWriter {
    private OutboxMessage writtenMessage;

    @Override
    public UUID write(OutboxMessage message) {
      this.writtenMessage = message;
      return UUID.randomUUID();
    }
  }

  private FakeOutboxWriter fakeOutboxWriter;
  private OutboxOtpEmailSender otpEmailSender;

  @BeforeEach
  void setUp() {
    fakeOutboxWriter = new FakeOutboxWriter();
    otpEmailSender = new OutboxOtpEmailSender(fakeOutboxWriter);
  }

  @Test
  void sendOtp_forRegistration_writesExpectedOutboxMessage() {
    otpEmailSender.sendOtp("user@example.com", OtpPurpose.REGISTRATION, "123456", 600);

    OutboxMessage message = fakeOutboxWriter.writtenMessage;
    assertThat(message).isNotNull();
    assertThat(message.topic()).isEqualTo(KafkaTopics.ACCOUNT_TOPIC);
    assertThat(message.aggregateType()).isEqualTo("REGISTRATION");
    assertThat(message.aggregateId()).isEqualTo("user@example.com");
    assertThat(message.eventType()).isEqualTo("EMAIL_OTP_REQUESTED");
    assertThat(message.eventVersion()).isEqualTo(1);

    @SuppressWarnings("unchecked")
    Map<String, Object> payload = (Map<String, Object>) message.payload();
    assertThat(payload)
        .containsEntry("email", "user@example.com")
        .containsEntry("purpose", "REGISTRATION")
        .containsEntry("otp", "123456")
        .containsEntry("expiresInSeconds", 600);
  }

  @Test
  void sendOtp_forPasswordReset_usesAccountAggregateType() {
    otpEmailSender.sendOtp("reset@example.com", OtpPurpose.PASSWORD_RESET, "654321", 300);

    OutboxMessage message = fakeOutboxWriter.writtenMessage;
    assertThat(message).isNotNull();
    assertThat(message.aggregateType()).isEqualTo("ACCOUNT");
    assertThat(message.aggregateId()).isEqualTo("reset@example.com");

    @SuppressWarnings("unchecked")
    Map<String, Object> payload = (Map<String, Object>) message.payload();
    assertThat(payload)
        .containsEntry("email", "reset@example.com")
        .containsEntry("purpose", "PASSWORD_RESET");
  }
}
