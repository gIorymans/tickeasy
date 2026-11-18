package com.tickeasy.common.enums;

/**
 * State of one seat in a session as shown to buyers (booking-service.md 3.5): {@code HELD} comes
 * from a seat lock in Redis, {@code SOLD} from the seat state of the session.
 */
public enum SeatStatus {
  AVAILABLE,
  HELD,
  SOLD
}
