package com.tickeasy.notification.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import com.tickeasy.notification.repository.NotificationRepository;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/** Sends emails and SMS messages and keeps the delivery history in {@code notifications}. */
@Slf4j
@Service
@RequiredArgsConstructor
public class DeliveryService {

  private static final int MAX_ERROR_LENGTH = 1000;

  private final EmailSender emailSender;
  private final SmsSender smsSender;
  private final NotificationRepository notificationRepository;

  /**
   * Sends an email caused by a Kafka event and records it as SENT. A sending failure is thrown so
   * the consumer rolls back and Kafka redelivers the event.
   */
  public void sendEmailAndRecord(
      String to,
      UUID accountId,
      String templateCode,
      String eventType,
      Notification.ReferenceType refType,
      UUID refId,
      EmailContent content) {
    emailSender.sendHtmlEmail(to, content.subject(), content.text(), content.html());
    Instant now = Instant.now();
    Notification notification =
        Notification.builder()
            .templateCode(templateCode)
            .recipientAccountId(accountId)
            .recipientAddressEnc(to)
            .channel(NotificationTemplate.Channel.EMAIL)
            .eventType(eventType)
            .refType(refType)
            .refId(refId)
            .status(Notification.Status.SENT)
            .attemptCount(1)
            .sentAt(now)
            .build();
    notificationRepository.save(notification);
  }

  /** Builds a PENDING delivery that has not been saved yet. */
  public Notification newDelivery(
      UUID campaignId,
      String templateCode,
      UUID accountId,
      String address,
      NotificationTemplate.Channel channel,
      String eventType,
      Notification.ReferenceType refType,
      UUID refId,
      JsonNode params) {
    return Notification.builder()
        .campaignId(campaignId)
        .templateCode(templateCode)
        .recipientAccountId(accountId)
        .recipientAddressEnc(address)
        .channel(channel)
        .eventType(eventType)
        .refType(refType)
        .refId(refId)
        .params(params)
        .status(Notification.Status.PENDING)
        .attemptCount(0)
        .build();
  }

  /**
   * Makes one delivery attempt and saves the outcome. It never throws: a failure is stored as
   * FAILED with its error, so one bad address does not stop a campaign.
   *
   * @return true when the provider accepted the message
   */
  public boolean deliverEmail(Notification notification, EmailContent content) {
    notification.setAttemptCount(notification.getAttemptCount() + 1);
    try {
      emailSender.sendHtmlEmail(
          notification.getRecipientAddressEnc(), content.subject(), content.text(), content.html());
      markSent(notification);
      return true;
    } catch (Exception ex) {
      markFailed(notification, ex);
      return false;
    }
  }

  /** Same as {@link #deliverEmail} for an SMS delivery. */
  public boolean deliverSms(Notification notification, String content) {
    notification.setAttemptCount(notification.getAttemptCount() + 1);
    try {
      smsSender.sendSms(notification.getRecipientAddressEnc(), content);
      markSent(notification);
      return true;
    } catch (Exception ex) {
      markFailed(notification, ex);
      return false;
    }
  }

  private void markSent(Notification notification) {
    notification.setStatus(Notification.Status.SENT);
    notification.setSentAt(Instant.now());
    notification.setLastError(null);
    notificationRepository.save(notification);
  }

  private void markFailed(Notification notification, Exception ex) {
    log.warn("Delivery {} failed: {}", notification.getId(), ex.getMessage());
    String error = String.valueOf(ex.getMessage());
    if (error.length() > MAX_ERROR_LENGTH) {
      error = error.substring(0, MAX_ERROR_LENGTH);
    }
    notification.setStatus(Notification.Status.FAILED);
    notification.setLastError(error);
    notificationRepository.save(notification);
  }
}
