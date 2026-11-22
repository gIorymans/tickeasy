package com.tickeasy.notification.model.dto;

import com.tickeasy.common.validation.ValidEnum;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import lombok.Data;

/** Query of the audience estimate; {@code channel} defaults to {@code EMAIL}. */
@Data
public class BroadcastAudienceRequest {
  @ValidEnum(
      enumClass = NotificationTemplate.Channel.class,
      message = "NOTIFICATION_BROADCAST_CHANNEL_INVALID")
  private String channel;

  public NotificationTemplate.Channel resolvedChannel() {
    return channel == null
        ? NotificationTemplate.Channel.EMAIL
        : NotificationTemplate.Channel.valueOf(channel);
  }
}
