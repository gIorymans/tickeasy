package com.tickeasy.gateway.model.enums;

/** How the waiting room of a session is switched on. Manual modes override SigNoz alerts. */
public enum WaitingRoomMode {
  /** Enabled while a SigNoz alert fires, then until the queue is drained. */
  AUTO,
  /** Always enabled. */
  ON,
  /** Disabled for new buyers; buyers already queued are still admitted in batches. */
  OFF
}
