package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.BroadcastCampaign;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BroadcastCampaignRepository extends JpaRepository<BroadcastCampaign, UUID> {
  List<BroadcastCampaign> findByStatusAndScheduledAtLessThanEqual(
      BroadcastCampaign.Status status, Instant now);

  List<BroadcastCampaign> findByOrgId(UUID id);

  Page<BroadcastCampaign> findByOrgIdAndEventIdOrderByCreatedAtDesc(
      UUID orgId, UUID eventId, Pageable pageable);

  Optional<BroadcastCampaign> findByIdAndOrgIdAndEventId(UUID id, UUID orgId, UUID eventId);

  /** Moves a due scheduled campaign to PROCESSING; 0 when another node or a cancel won. */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update BroadcastCampaign c set c.status = 'PROCESSING', c.startedAt = :now"
          + " where c.id = :id and c.status = 'SCHEDULED' and c.scheduledAt <= :now")
  int claimDue(@Param("id") UUID id, @Param("now") Instant now);

  /** Cancels a campaign that is still scheduled in the future; 0 when it can no longer be. */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update BroadcastCampaign c set c.status = 'CANCELLED', c.completedAt = :now"
          + " where c.id = :id and c.status = 'SCHEDULED' and c.scheduledAt > :now")
  int cancelScheduled(@Param("id") UUID id, @Param("now") Instant now);
}
