package com.tickeasy.gateway.model.enums;

public enum WaitingRoomEntryStatus {
  /** In the queue, waiting for an admission batch. */
  WAITING,
  /** Holds a queue pass that is still valid. */
  ADMITTED,
  /** Inventory ran out before the entry was admitted; the queue was closed. */
  SOLD_OUT,
  /** The queue pass expired or was consumed by a successful reservation. */
  EXPIRED;

  public boolean isTerminal() {
    return this != WAITING;
  }
}
