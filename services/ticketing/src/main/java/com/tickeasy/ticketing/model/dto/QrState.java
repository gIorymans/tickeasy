package com.tickeasy.ticketing.model.dto;

/** What the ticket detail shows in place of, or as, the QR code (dynamic-qr-flow.md 1.1). */
public enum QrState {
  /** Valid and inside the display window: the QR key is returned. */
  ACTIVE,
  /** Valid but earlier than {@code startsAt - 24h}. */
  LOCKED,
  /** Already checked in. */
  USED,
  /** Voided, or being cancelled. */
  VOIDED,
  /** Valid but after {@code checkinClosesAt}. */
  EXPIRED
}
