package com.tickeasy.notification.service;

import com.tickeasy.notification.model.entity.BroadcastCampaign;
import com.tickeasy.notification.model.entity.InAppNotification;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import com.tickeasy.notification.model.entity.OrderRecipient;
import com.tickeasy.notification.repository.BroadcastCampaignRepository;
import com.tickeasy.notification.repository.NotificationRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository.Recipient;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Sends a PROCESSING campaign to its audience in batches. It is idempotent: one delivery exists per
 * campaign and address, so a redelivered command only sends to addresses not yet handled, and the
 * counters are recomputed from the delivery records after every batch.
 */
@Slf4j
@Service
public class BroadcastSender {

  private static final String TEMPLATE_CODE = "BROADCAST";
  private static final String EVENT_TYPE = "BROADCAST";
  private static final String MY_TICKETS_PATH = "/my-tickets";
  private static final int IN_APP_BODY_LIMIT = 1000;

  private final BroadcastCampaignRepository campaignRepository;
  private final OrderRecipientRepository orderRecipientRepository;
  private final NotificationRepository notificationRepository;
  private final DeliveryService deliveryService;
  private final InAppNotificationService inAppNotificationService;
  private final int batchSize;

  public BroadcastSender(
      BroadcastCampaignRepository campaignRepository,
      OrderRecipientRepository orderRecipientRepository,
      NotificationRepository notificationRepository,
      DeliveryService deliveryService,
      InAppNotificationService inAppNotificationService,
      @Value("${tickeasy.notification.broadcast.batch-size}") int batchSize) {
    this.campaignRepository = campaignRepository;
    this.orderRecipientRepository = orderRecipientRepository;
    this.notificationRepository = notificationRepository;
    this.deliveryService = deliveryService;
    this.inAppNotificationService = inAppNotificationService;
    this.batchSize = batchSize;
  }

  /** Sends the campaign unless it is no longer PROCESSING. */
  public void send(UUID campaignId) {
    Optional<BroadcastCampaign> found = campaignRepository.findById(campaignId);
    if (found.isEmpty() || found.get().getStatus() != BroadcastCampaign.Status.PROCESSING) {
      log.info("Skipping broadcast {}: missing or not PROCESSING", campaignId);
      return;
    }
    BroadcastCampaign campaign = found.get();
    EmailContent email = renderEmail(campaign);

    int offset = 0;
    while (true) {
      List<Recipient> batch = loadBatch(campaign, offset);
      if (batch.isEmpty()) {
        break;
      }
      for (Recipient recipient : batch) {
        sendOne(campaign, recipient, email);
      }
      updateCounters(campaign);
      offset += batch.size();
    }
    finish(campaign);
  }

  private List<Recipient> loadBatch(BroadcastCampaign campaign, int offset) {
    if (campaign.getChannel() == NotificationTemplate.Channel.SMS) {
      return orderRecipientRepository.findSmsRecipients(
          campaign.getOrgId(), campaign.getEventId(), campaign.getSessionId(), batchSize, offset);
    }
    return orderRecipientRepository.findEmailRecipients(
        campaign.getOrgId(), campaign.getEventId(), campaign.getSessionId(), batchSize, offset);
  }

  private void sendOne(BroadcastCampaign campaign, Recipient recipient, EmailContent email) {
    UUID campaignId = campaign.getId();
    String address = recipient.getAddress();
    if (notificationRepository.existsByCampaignIdAndRecipientAddressEnc(campaignId, address)) {
      return;
    }
    UUID accountId = UUID.fromString(recipient.getAccountId());
    Notification delivery =
        deliveryService.newDelivery(
            campaignId,
            TEMPLATE_CODE,
            accountId,
            address,
            campaign.getChannel(),
            EVENT_TYPE,
            Notification.ReferenceType.EVENT,
            campaign.getEventId(),
            null);
    if (campaign.getChannel() == NotificationTemplate.Channel.SMS) {
      deliveryService.deliverSms(delivery, campaign.getContent());
    } else {
      deliveryService.deliverEmail(delivery, email);
    }
    publishInApp(campaign, accountId);
  }

  private void publishInApp(BroadcastCampaign campaign, UUID accountId) {
    String body = campaign.getContent();
    if (body.length() > IN_APP_BODY_LIMIT) {
      body = body.substring(0, IN_APP_BODY_LIMIT);
    }
    inAppNotificationService.publish(
        accountId,
        InAppNotification.Type.EVENT,
        campaign.getTitle(),
        body,
        MY_TICKETS_PATH,
        Notification.ReferenceType.EVENT,
        campaign.getEventId());
  }

  private EmailContent renderEmail(BroadcastCampaign campaign) {
    if (campaign.getChannel() != NotificationTemplate.Channel.EMAIL) {
      return null;
    }
    Optional<OrderRecipient> named =
        orderRecipientRepository
            .findFirstByOrgIdAndEventIdAndEventNameIsNotNullOrderByUpdatedAtDesc(
                campaign.getOrgId(), campaign.getEventId());
    String eventName = named.map(OrderRecipient::getEventName).orElse(null);
    String subject = campaign.getSubject() == null ? campaign.getTitle() : campaign.getSubject();
    return BroadcastEmailTemplate.render(
        new BroadcastEmailTemplate.Data(subject, campaign.getContent(), eventName));
  }

  private void updateCounters(BroadcastCampaign campaign) {
    long sent =
        notificationRepository.countByCampaignIdAndStatus(
            campaign.getId(), Notification.Status.SENT);
    long failed =
        notificationRepository.countByCampaignIdAndStatus(
            campaign.getId(), Notification.Status.FAILED);
    campaign.setSentCount((int) sent);
    campaign.setFailedCount((int) failed);
    campaignRepository.save(campaign);
  }

  private void finish(BroadcastCampaign campaign) {
    updateCounters(campaign);
    int handled = campaign.getSentCount() + campaign.getFailedCount();
    boolean nothingSent = handled == 0 || campaign.getSentCount() == 0;
    campaign.setRecipientCount(handled);
    campaign.setStatus(
        nothingSent ? BroadcastCampaign.Status.FAILED : BroadcastCampaign.Status.COMPLETED);
    campaign.setCompletedAt(Instant.now());
    campaignRepository.save(campaign);
    log.info(
        "Broadcast {} finished {}: sent {}, failed {}",
        campaign.getId(),
        campaign.getStatus(),
        campaign.getSentCount(),
        campaign.getFailedCount());
  }
}
