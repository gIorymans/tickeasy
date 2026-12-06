package com.tickeasy.notification.service.impl;

import com.tickeasy.notification.service.EmailContent;
import com.tickeasy.notification.service.EmailSender;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Fallback email sender for local development and testing. Logs safe delivery metadata without
 * exposing OTP or sensitive content.
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "tickeasy.mail.enabled", havingValue = "false", matchIfMissing = true)
public class LoggingEmailSender implements EmailSender {

  @Override
  public void sendEmail(String to, String subject, String body) {
    log.info("[DEV EMAIL SENDER] Delivered email to: {}, subject: {}", to, subject);
  }

  @Override
  public void sendHtmlEmail(String to, String subject, String textBody, String htmlBody) {
    log.info("[DEV EMAIL SENDER] Delivered HTML email to: {}, subject: {}", to, subject);
  }

  @Override
  public void sendOtpEmail(String to, String purpose, EmailContent content) {
    log.info(
        "[DEV EMAIL SENDER] Delivered OTP email to: {}, purpose: {}, subject: {}",
        to,
        purpose,
        content.subject());
  }
}
