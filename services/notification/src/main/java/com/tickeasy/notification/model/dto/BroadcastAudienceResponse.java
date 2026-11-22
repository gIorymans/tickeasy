package com.tickeasy.notification.model.dto;

import java.util.List;
import java.util.UUID;

/**
 * Recipients a broadcast would reach, counted by distinct address, so one buyer holding several
 * tickets counts once.
 *
 * @param channel channel the counts are for
 * @param recipients first row has {@code sessionId = null} and counts the whole event; one row per
 *     session that has buyers follows
 */
public record BroadcastAudienceResponse(String channel, List<Row> recipients) {

  /** Distinct recipients of one session, or of the whole event when {@code sessionId} is null. */
  public record Row(UUID sessionId, long count) {}
}
