package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.common.exception.ErrorCode;
import org.springframework.stereotype.Component;

/** Ordering rules between the four instants of a session, checked on the merged result. */
@Component
public class SessionScheduleValidator {

  /**
   * Requires the session to end after it starts and check-in to close after it opens. Overlapping
   * sessions of one event are allowed.
   *
   * @throws EventException {@code CATALOG_SESSION_END_BEFORE_START} or {@code
   *     CATALOG_SESSION_CHECKIN_WINDOW_INVALID}
   */
  public void validate(EventSession session) {
    if (!session.getEndsAt().isAfter(session.getStartsAt())) {
      throw new EventException(ErrorCode.CATALOG_SESSION_END_BEFORE_START);
    }
    if (!session.getCheckinClosesAt().isAfter(session.getCheckinOpensAt())) {
      throw new EventException(ErrorCode.CATALOG_SESSION_CHECKIN_WINDOW_INVALID);
    }
  }
}
