package com.tickeasy.notification.model.dto;

import com.tickeasy.notification.model.entity.InAppNotification;
import java.time.Instant;
import java.util.UUID;

/** One in-app notification; {@code readAt} is null while unread. */
public record NotificationResponse(
    UUID id,
    String type,
    String title,
    String body,
    String linkUrl,
    String refType,
    UUID refId,
    Instant readAt,
    Instant createdAt) {

  public static NotificationResponse from(InAppNotification n) {
    String refType = n.getRefType() == null ? null : n.getRefType().name();
    return new NotificationResponse(
        n.getId(),
        n.getType().name(),
        n.getTitle(),
        n.getBody(),
        n.getLinkUrl(),
        refType,
        n.getRefId(),
        n.getReadAt(),
        n.getCreatedAt());
  }
}
