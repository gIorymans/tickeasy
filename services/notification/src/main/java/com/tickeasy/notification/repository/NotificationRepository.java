package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.Notification;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
  Page<Notification> findByCampaignId(UUID id, Pageable pageable);

  boolean existsByCampaignIdAndRecipientAddressEnc(UUID campaignId, String address);

  long countByCampaignIdAndStatus(UUID campaignId, Notification.Status status);

  List<Notification> findByStatusAndNextRetryAtLessThanEqual(
      Notification.Status status, Instant now);
}
