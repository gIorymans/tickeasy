package com.tickeasy.notification.service.impl;

import com.tickeasy.notification.service.EmailContent;
import com.tickeasy.notification.service.EmailSender;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/** Sends emails using JavaMailSender over SMTP when tickeasy.mail.enabled=true. */
@Slf4j
@Component
@ConditionalOnProperty(name = "tickeasy.mail.enabled", havingValue = "true")
public class SmtpEmailSender implements EmailSender {

  private final JavaMailSender mailSender;
  private final String fromAddress;

  public SmtpEmailSender(
      JavaMailSender mailSender,
      @Value("${tickeasy.mail.from:noreply@tickeasy.com}") String fromAddress) {
    this.mailSender = mailSender;
    this.fromAddress = fromAddress;
  }

  @Override
  public void sendEmail(String to, String subject, String body) {
    try {
      SimpleMailMessage message = new SimpleMailMessage();
      message.setFrom(fromAddress);
      message.setTo(to);
      message.setSubject(subject);
      message.setText(body);
      mailSender.send(message);
      log.info("Sent email successfully to recipient: {}", to);
    } catch (Exception e) {
      log.error("Failed to send email to recipient: {}, error: {}", to, e.getMessage());
      throw new IllegalStateException("Failed to send email to " + to, e);
    }
  }

  @Override
  public void sendHtmlEmail(String to, String subject, String textBody, String htmlBody) {
    try {
      MimeMessage message = mailSender.createMimeMessage();
      MimeMessageHelper helper =
          new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
      helper.setFrom(fromAddress);
      helper.setTo(to);
      helper.setSubject(subject);
      helper.setText(textBody, htmlBody);
      mailSender.send(message);
      log.info("Sent HTML email successfully to recipient: {}", to);
    } catch (Exception e) {
      log.error("Failed to send HTML email to recipient: {}, error: {}", to, e.getMessage());
      throw new IllegalStateException("Failed to send email to " + to, e);
    }
  }

  @Override
  public void sendOtpEmail(String to, String purpose, EmailContent content) {
    log.info("Sending OTP email via SMTP to: {}, purpose: {}", to, purpose);
    sendHtmlEmail(to, content.subject(), content.text(), content.html());
  }
}
