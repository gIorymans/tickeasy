package com.tickeasy.gateway.model.enums;

/** How the waiting room of a session is switched on. Manual modes override SigNoz alerts. */
public enum WaitingRoomMode {
  /**
   * Always enabled when the event has its waiting room turned on; otherwise enabled while a SigNoz
   * alert fires, then until the queue is drained.
   */
  AUTO,
  /**
   * Always enabled. A buyer who finds the queue empty while the current admission batch has room is
   * still admitted at once.
   */
  ON,
  /**
   * Disabled for new buyers, even when the event has its waiting room turned on; buyers already
   * queued are still admitted in batches.
   */
  OFF
}
