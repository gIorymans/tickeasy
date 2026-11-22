package com.tickeasy.notification.model.dto;

import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/**
 * Broadcast to the buyers of an event.
 *
 * @param sessionId limits the audience to one session; null sends to the whole event
 * @param channel {@code EMAIL} or {@code SMS}
 * @param title internal campaign name; also the email subject
 * @param content message body
 * @param scheduledAt UTC send time; null sends immediately
 */
public record CreateBroadcastRequest(
    @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_BROADCAST_SESSION_ID_INVALID")
        String sessionId,
    @NotNull(message = "NOTIFICATION_BROADCAST_CHANNEL_INVALID")
        @ValidEnum(
            enumClass = NotificationTemplate.Channel.class,
            message = "NOTIFICATION_BROADCAST_CHANNEL_INVALID")
        String channel,
    @NotBlank(message = "NOTIFICATION_BROADCAST_TITLE_INVALID")
        @Size(max = 255, message = "NOTIFICATION_BROADCAST_TITLE_INVALID")
        String title,
    @NotBlank(message = "NOTIFICATION_BROADCAST_CONTENT_INVALID")
        @Size(max = 5000, message = "NOTIFICATION_BROADCAST_CONTENT_INVALID")
        String content,
    Instant scheduledAt) {}
