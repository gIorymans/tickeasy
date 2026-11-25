package com.tickeasy.ticketing.service;

import java.util.OptionalLong;
import java.util.UUID;

/** Port for maintaining and reading realtime check-in counters per session. */
public interface CheckinCounterPort {

  /** Increments the check-in counter of a session after a {@code VALID -> CHECKED_IN} commit. */
  void increment(UUID sessionId);

  /** Reads the cached check-in count of a session, or empty when absent or unavailable. */
  OptionalLong getCount(UUID sessionId);
}
