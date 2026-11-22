package com.tickeasy.notification.model.dto;

import com.tickeasy.common.dto.PageRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Query of the notification inbox: pagination plus {@code unread=true} to list unread only. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ListNotificationsRequest extends PageRequest {
  private boolean unread;
}
