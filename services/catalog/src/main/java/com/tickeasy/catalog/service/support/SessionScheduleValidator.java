package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Rules between the four instants of a session, checked on the merged result. */
@Component
public class SessionScheduleValidator {
  private static final Duration CHECKIN_CLOSE_GRACE = Duration.ofHours(24);

  /**
   * Requires a future start, an end after it, and a check-in window that opens by the start and
   * closes after it, at most 24 hours past the end. Overlapping sessions of one event are allowed.
   *
   * @throws EventException {@code CATALOG_SESSION_START_IN_PAST}, {@code
   *     CATALOG_SESSION_END_BEFORE_START} or {@code CATALOG_SESSION_CHECKIN_WINDOW_INVALID}
   */
  public void validate(EventSession session) {
    if (!session.getStartsAt().isAfter(Instant.now())) {
      throw new EventException(ErrorCode.CATALOG_SESSION_START_IN_PAST);
    }
    if (!session.getEndsAt().isAfter(session.getStartsAt())) {
      throw new EventException(ErrorCode.CATALOG_SESSION_END_BEFORE_START);
    }
    if (!session.getCheckinClosesAt().isAfter(session.getCheckinOpensAt())
        || session.getCheckinOpensAt().isAfter(session.getStartsAt())
        || !session.getCheckinClosesAt().isAfter(session.getStartsAt())
        || session.getCheckinClosesAt().isAfter(session.getEndsAt().plus(CHECKIN_CLOSE_GRACE))) {
      throw new EventException(ErrorCode.CATALOG_SESSION_CHECKIN_WINDOW_INVALID);
    }
  }
}
