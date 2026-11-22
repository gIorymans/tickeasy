package com.tickeasy.notification.service;

import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.notification.model.dto.ListNotificationsRequest;
import com.tickeasy.notification.model.dto.MarkAllReadResponse;
import com.tickeasy.notification.model.dto.NotificationResponse;
import com.tickeasy.notification.model.entity.InAppNotification;
import com.tickeasy.notification.model.entity.Notification;
import java.util.UUID;

/** In-app notification inbox (the bell icon) of one account. */
public interface InAppNotificationService {

  /** Lists the inbox of the account, newest first; {@code unread} limits it to unread items. */
  PageResponse<NotificationResponse> list(UUID accountId, ListNotificationsRequest request);

  /** Marks every unread notification of the account read. */
  MarkAllReadResponse markAllRead(UUID accountId);

  /**
   * Marks one notification read; a repeated call keeps the first read time.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code NOTIFICATION_NOT_FOUND} when the
   *     notification does not exist or belongs to another account
   */
  NotificationResponse markRead(UUID accountId, UUID notificationId);

  /** Adds an unread notification to the inbox of an account. */
  void publish(
      UUID accountId,
      InAppNotification.Type type,
      String title,
      String body,
      String linkUrl,
      Notification.ReferenceType refType,
      UUID refId);
}
