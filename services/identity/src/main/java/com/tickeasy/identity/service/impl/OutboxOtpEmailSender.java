package com.tickeasy.identity.service.impl;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.service.OtpSender;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dispatches OTP email requests by writing an EMAIL_OTP_REQUESTED event to the transactional outbox
 * table.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OutboxOtpEmailSender implements OtpSender {

  private final OutboxWriter outboxWriter;

  @Override
  @Transactional
  public void sendOtp(String email, OtpPurpose purpose, String otp, int expiresInSeconds) {
    log.info("Queueing email OTP request for purpose: {}", purpose);

    String aggregateType = (purpose == OtpPurpose.REGISTRATION) ? "REGISTRATION" : "ACCOUNT";

    Map<String, Object> payload =
        Map.of(
            "email", email,
            "purpose", purpose.name(),
            "otp", otp,
            "expiresInSeconds", expiresInSeconds);

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.ACCOUNT_TOPIC)
            .aggregateType(aggregateType)
            .aggregateId(email)
            .eventType("EMAIL_OTP_REQUESTED")
            .eventVersion(1)
            .payload(payload)
            .build());
  }
}
