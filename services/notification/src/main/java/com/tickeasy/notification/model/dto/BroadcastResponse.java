package com.tickeasy.notification.model.dto;

import com.tickeasy.notification.model.entity.BroadcastCampaign;
import java.time.Instant;
import java.util.UUID;

/** One broadcast campaign with its delivery progress. */
public record BroadcastResponse(
    UUID id,
    UUID orgId,
    UUID eventId,
    UUID createdBy,
    UUID sessionId,
    String channel,
    String title,
    String subject,
    String content,
    String status,
    int recipientCount,
    int sentCount,
    int failedCount,
    Instant scheduledAt,
    Instant startedAt,
    Instant completedAt,
    Instant createdAt) {

  public static BroadcastResponse from(BroadcastCampaign c) {
    return new BroadcastResponse(
        c.getId(),
        c.getOrgId(),
        c.getEventId(),
        c.getCreatedBy(),
        c.getSessionId(),
        c.getChannel().name(),
        c.getTitle(),
        c.getSubject(),
        c.getContent(),
        c.getStatus().name(),
        orZero(c.getRecipientCount()),
        orZero(c.getSentCount()),
        orZero(c.getFailedCount()),
        c.getScheduledAt(),
        c.getStartedAt(),
        c.getCompletedAt(),
        c.getCreatedAt());
  }

  private static int orZero(Integer value) {
    return value == null ? 0 : value;
  }
}
