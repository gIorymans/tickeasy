package com.tickeasy.identity.config;

import com.tickeasy.identity.service.OrganizerApplicationSupplementDeadlineService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** Periodic enforcement of organizer application supplement deadlines. */
@Slf4j
@Configuration
@EnableScheduling
@RequiredArgsConstructor
@ConditionalOnProperty(
    name = "tickeasy.admin.supplement-job.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class OrganizerApplicationSchedulingConfig {

  private final OrganizerApplicationSupplementDeadlineService deadlineService;

  /** Expires first, so an application past its deadline never gets a late reminder. */
  @Scheduled(
      initialDelayString = "${tickeasy.admin.supplement-job.initial-delay:30s}",
      fixedDelayString = "${tickeasy.admin.supplement-job.delay:5m}")
  public void enforceSupplementDeadlines() {
    Instant now = Instant.now();
    int expired = deadlineService.expireOverdue(now);
    int reminded = deadlineService.sendReminders(now);
    if (expired > 0 || reminded > 0) {
      log.info("Supplement deadline job: {} expired, {} reminded", expired, reminded);
    }
  }
}
