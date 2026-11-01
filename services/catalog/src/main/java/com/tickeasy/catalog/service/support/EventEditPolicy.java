package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Which edits an event still accepts. Content shown to buyers may change after approval except for
 * the parts that need review; schedule and ticket configuration change only before first approval.
 */
@Component
public class EventEditPolicy {
  private static final Set<EventStatus> CONTENT_EDITABLE =
      Set.of(EventStatus.DRAFT, EventStatus.REJECTED, EventStatus.APPROVED, EventStatus.PUBLISHED);
  private static final Set<EventStatus> CONFIGURATION_EDITABLE =
      Set.of(EventStatus.DRAFT, EventStatus.REJECTED);

  /**
   * Requires a state in which content or the banner may be edited.
   *
   * @throws EventException {@code CATALOG_EVENT_STATE_CONFLICT} in any other state
   */
  public void requireContentEditable(Event event) {
    if (!CONTENT_EDITABLE.contains(event.getStatus())) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
  }

  /** Whether the event has been approved, or its fee rate locked, at any time. */
  public boolean isReviewed(Event event) {
    return event.getFirstApprovedAt() != null
        || event.getFeeLockedAt() != null
        || event.getStatus() == EventStatus.APPROVED
        || event.getStatus() == EventStatus.PUBLISHED
        || (event.getApproval() != null
            && event.getApproval().getStatus() == Event.ApprovalStatus.APPROVED);
  }

  /**
   * Requires an event that was never approved, for schedule and ticket configuration.
   *
   * @throws EventException {@code CATALOG_EVENT_REVIEW_REQUIRED} for a reviewed event, {@code
   *     CATALOG_EVENT_STATE_CONFLICT} for a state that is neither draft nor rejected
   */
  public void requireNeverApproved(Event event) {
    if (isReviewed(event)) {
      throw new EventException(ErrorCode.CATALOG_EVENT_REVIEW_REQUIRED);
    }
    if (!CONFIGURATION_EDITABLE.contains(event.getStatus())) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
  }

  /**
   * Requires a draft that was never submitted, approved or fee-locked.
   *
   * @throws EventException {@code CATALOG_EVENT_STATE_CONFLICT} otherwise
   */
  public void requireDeletable(Event event) {
    if (event.getStatus() != EventStatus.DRAFT
        || event.getFirstApprovedAt() != null
        || event.getFeeLockedAt() != null
        || event.getApproval() != null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
  }
}
