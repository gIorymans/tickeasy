package com.tickeasy.notification.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.notification.model.dto.ListNotificationsRequest;
import com.tickeasy.notification.model.dto.MarkAllReadResponse;
import com.tickeasy.notification.model.dto.MarkReadRequest;
import com.tickeasy.notification.model.dto.NotificationResponse;
import com.tickeasy.notification.service.InAppNotificationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** In-app notification inbox of the signed-in account, whatever its role. */
@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
@Validated
public class NotificationController {

  private final InAppNotificationService notificationService;

  /**
   * Lists the inbox, newest first ({@code ?unread=true&page=0&size=20}). The unread count is the
   * {@code totalElements} of {@code unread=true}.
   *
   * @return HTTP 200 with one page of notifications
   */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<NotificationResponse>>> list(
      @Valid ListNotificationsRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(notificationService.list(actor.getUserId(), request)));
  }

  /**
   * Marks every unread notification read. The body is optional; when sent it must be {@code
   * {"read": true}}.
   *
   * @return HTTP 200 with the number of notifications that changed
   */
  @PatchMapping
  public ResponseEntity<ApiResponse<MarkAllReadResponse>> markAllRead(
      @Valid @RequestBody(required = false) MarkReadRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(notificationService.markAllRead(actor.getUserId())));
  }

  /**
   * Marks one notification read; repeating the call is harmless.
   *
   * @return HTTP 200 with the notification, 404 {@code NOTIFICATION_NOT_FOUND} when it is missing
   *     or belongs to another account
   */
  @PatchMapping("/{notificationId}")
  public ResponseEntity<ApiResponse<NotificationResponse>> markRead(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_ID_INVALID")
          String notificationId,
      @Valid @RequestBody(required = false) MarkReadRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            notificationService.markRead(actor.getUserId(), UUID.fromString(notificationId))));
  }
}
