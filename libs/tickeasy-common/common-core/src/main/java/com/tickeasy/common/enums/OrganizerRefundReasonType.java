package com.tickeasy.common.enums;

/**
 * Why an organizer asks for a full refund of sessions. The reason is snapshotted on the refund
 * request and carried to Booking, Ticketing and Analytics, which must not infer cancellation from
 * the refund status alone (organizer-refund-request-flow.md 1.1).
 */
public enum OrganizerRefundReasonType {
  /** One or more sessions are cancelled; unused tickets are voided. */
  SESSION_CANCELLED,
  /** The whole event is cancelled; unused tickets of every session are voided. */
  EVENT_CANCELLED,
  /** The event was interrupted while running; unused tickets are voided. */
  EVENT_INTERRUPTED,
  /** Goodwill refund; sessions, tickets and check-in history stay as they are. */
  ORGANIZER_COMPENSATION;

  /** Whether the reason cancels the affected sessions and voids their unused tickets. */
  public boolean cancelsSessions() {
    return this != ORGANIZER_COMPENSATION;
  }
}
