package com.tickeasy.ticketing.model.dto;

/** Verification verdict of a single check-in scan stored in {@code checkin_scans.result}. */
public enum CheckinResult {
  ACCEPTED,
  ALREADY_CHECKED_IN,
  WRONG_EVENT,
  WRONG_SESSION,
  INVALID
}
