package com.tickeasy.gateway.model.dto.response;

import com.tickeasy.gateway.model.enums.WaitingRoomMode;
import lombok.Builder;
import lombok.Value;

/** API representation of the waiting room state of a session. */
@Value
@Builder
public class WaitingRoomSessionResponse {
  String sessionId;
  WaitingRoomMode mode;

  /** Whether new buyers are queued right now rather than admitted at once. */
  boolean enabled;

  long queueLength;
  long activeSessionAlerts;
  long activeGlobalAlerts;
  Long remainingTickets;

  /** Whether the organizer turned the waiting room on for the session's event. */
  boolean eventWaitingRoomEnabled;
}
