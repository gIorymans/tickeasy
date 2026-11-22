package com.tickeasy.notification.service.impl;

import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.notification.model.dto.ListNotificationsRequest;
import com.tickeasy.notification.model.dto.MarkAllReadResponse;
import com.tickeasy.notification.model.dto.NotificationResponse;
import com.tickeasy.notification.model.entity.InAppNotification;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.repository.InAppNotificationRepository;
import com.tickeasy.notification.service.InAppNotificationService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InAppNotificationServiceImpl implements InAppNotificationService {

  private final InAppNotificationRepository repository;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<NotificationResponse> list(UUID accountId, ListNotificationsRequest request) {
    PageRequest pageable = PageRequest.of(request.getPage(), request.getSize());
    Page<InAppNotification> page;
    if (request.isUnread()) {
      page = repository.findByAccountIdAndReadAtIsNullOrderByCreatedAtDesc(accountId, pageable);
    } else {
      page = repository.findByAccountIdOrderByCreatedAtDesc(accountId, pageable);
    }
    List<NotificationResponse> content =
        page.getContent().stream().map(NotificationResponse::from).toList();
    return PageResponse.of(content, request.getPage(), request.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional
  public MarkAllReadResponse markAllRead(UUID accountId) {
    int updated = repository.markAllRead(accountId, Instant.now());
    return new MarkAllReadResponse(updated);
  }

  @Override
  @Transactional
  public NotificationResponse markRead(UUID accountId, UUID notificationId) {
    InAppNotification notification =
        repository
            .findByIdAndAccountId(notificationId, accountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_NOT_FOUND));
    // The conditional update is atomic and keeps the first read time on repeated calls.
    repository.markRead(notificationId, accountId, Instant.now());
    InAppNotification current = repository.findById(notification.getId()).orElse(notification);
    return NotificationResponse.from(current);
  }

  @Override
  @Transactional
  public void publish(
      UUID accountId,
      InAppNotification.Type type,
      String title,
      String body,
      String linkUrl,
      Notification.ReferenceType refType,
      UUID refId) {
    InAppNotification notification =
        InAppNotification.builder()
            .accountId(accountId)
            .type(type)
            .title(title)
            .body(body)
            .linkUrl(linkUrl)
            .refType(refType)
            .refId(refId)
            .build();
    repository.save(notification);
  }
}
