package com.tickeasy.gateway.model.dto.response;

import lombok.Builder;
import lombok.Value;

/** Acknowledgement of a SigNoz alert notification. */
@Value
@Builder
public class WaitingRoomAlertResponse {

  /** Alerts recorded as firing or resolved. */
  int processedAlerts;

  /**
   * Alerts ignored because the name, status or sessionId label was missing or invalid; the gateway
   * log names each one.
   */
  int skippedAlerts;
}
