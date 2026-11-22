package com.tickeasy.notification.scheduler;

import com.tickeasy.notification.model.entity.BroadcastCampaign;
import com.tickeasy.notification.repository.BroadcastCampaignRepository;
import com.tickeasy.notification.service.BroadcastService;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Starts scheduled campaigns whose time has come. Several nodes may run it: the claim is a
 * conditional update, so only one node queues each campaign.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BroadcastScheduler {

  private final BroadcastCampaignRepository campaignRepository;
  private final BroadcastService broadcastService;

  @Scheduled(fixedDelayString = "${tickeasy.notification.broadcast.scheduler-interval-ms}")
  public void startDueCampaigns() {
    List<BroadcastCampaign> due =
        campaignRepository.findByStatusAndScheduledAtLessThanEqual(
            BroadcastCampaign.Status.SCHEDULED, Instant.now());
    for (BroadcastCampaign campaign : due) {
      try {
        boolean started = broadcastService.startDue(campaign.getId());
        if (started) {
          log.info("Started scheduled broadcast {}", campaign.getId());
        }
      } catch (Exception ex) {
        log.error("Cannot start scheduled broadcast {}", campaign.getId(), ex);
      }
    }
  }
}
