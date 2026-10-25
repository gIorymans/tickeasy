package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.BroadcastCampaign;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BroadcastCampaignRepository extends JpaRepository<BroadcastCampaign, UUID> {
  List<BroadcastCampaign> findByStatusAndScheduledAtLessThanEqual(
      BroadcastCampaign.Status status, Instant now);

  List<BroadcastCampaign> findByOrgId(UUID id);
}
