package com.tickeasy.notification.service;

import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.notification.model.dto.BroadcastAudienceResponse;
import com.tickeasy.notification.model.dto.BroadcastResponse;
import com.tickeasy.notification.model.dto.CreateBroadcastRequest;
import com.tickeasy.notification.model.dto.ListBroadcastsRequest;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import java.util.UUID;

/**
 * Broadcasts of an organizer to the buyers of one event. Every method rechecks the current role and
 * event assignment of the actor in Identity.
 */
public interface BroadcastService {

  /** Lists the campaigns of the event, newest first. */
  PageResponse<BroadcastResponse> list(
      UUID organizationId, UUID actorId, UUID eventId, ListBroadcastsRequest request);

  /** Counts the distinct recipients a broadcast on the channel would reach, by session. */
  BroadcastAudienceResponse audience(
      UUID organizationId, UUID actorId, UUID eventId, NotificationTemplate.Channel channel);

  /**
   * Creates a campaign: {@code PROCESSING} and queued at once, or {@code SCHEDULED} when {@code
   * scheduledAt} is set. Sending runs asynchronously in batches.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code FORBIDDEN}, {@code
   *     NOTIFICATION_BROADCAST_SCHEDULE_INVALID}, {@code NOTIFICATION_BROADCAST_SESSION_NOT_FOUND},
   *     {@code NOTIFICATION_BROADCAST_NO_RECIPIENTS} or {@code NOTIFICATION_IDENTITY_UNAVAILABLE}
   */
  BroadcastResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateBroadcastRequest request);

  /**
   * Cancels a campaign that is scheduled for the future.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     NOTIFICATION_BROADCAST_NOT_FOUND} or {@code NOTIFICATION_BROADCAST_ALREADY_STARTED}
   */
  BroadcastResponse cancel(UUID organizationId, UUID actorId, UUID eventId, UUID broadcastId);

  /**
   * Starts a scheduled campaign whose time has come and queues it for sending.
   *
   * @return false when another node started it or it was cancelled first
   */
  boolean startDue(UUID campaignId);
}
