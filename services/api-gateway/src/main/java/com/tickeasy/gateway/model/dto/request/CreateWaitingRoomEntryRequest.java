package com.tickeasy.gateway.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Request payload for joining the waiting room of an event session. */
@Data
public class CreateWaitingRoomEntryRequest {

  /** Restricted to id characters because the value becomes part of Redis keys. */
  @NotBlank(message = "WAITING_ROOM_SESSION_ID_INVALID")
  @Pattern(regexp = "^[A-Za-z0-9-]{1,64}$", message = "WAITING_ROOM_SESSION_ID_INVALID")
  private String sessionId;
}
