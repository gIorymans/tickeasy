package com.tickeasy.gateway.model.dto.request;

import com.tickeasy.gateway.model.enums.WaitingRoomMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Request payload for switching the waiting room of a session on, off or back to automatic. */
@Data
public class UpdateWaitingRoomModeRequest {

  /**
   * Kept as a string so an unknown value fails validation with a waiting-room error code instead of
   * a generic JSON decoding error.
   */
  @NotBlank(message = "WAITING_ROOM_MODE_INVALID")
  @Pattern(regexp = "^(AUTO|ON|OFF)$", message = "WAITING_ROOM_MODE_INVALID")
  private String mode;

  public WaitingRoomMode toMode() {
    return WaitingRoomMode.valueOf(mode);
  }
}
