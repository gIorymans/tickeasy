package com.tickeasy.gateway.model.enums;

public enum WaitingRoomEntryStatus {
  /**
   * Joined before the sale starts; the order is drawn at random when it starts
   * (booking-reservation-business.md 4.4).
   */
  PRE_QUEUE,
  /** In the queue, waiting for an admission batch. */
  WAITING,
  /** Holds a queue pass that is still valid. */
  ADMITTED,
  /** Inventory ran out before the entry was admitted; the queue was closed. */
  SOLD_OUT,
  /** The session was cancelled; the queue was closed. */
  CANCELLED,
  /**
   * The queue pass expired or was consumed by a successful reservation, or the buyer left the
   * waiting room for longer than the presence timeout.
   */
  EXPIRED;

  public boolean isTerminal() {
    return this != WAITING && this != PRE_QUEUE;
  }
}
