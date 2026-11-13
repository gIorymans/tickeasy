package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * One row of the organizer application queue, also returned by every review action.
 *
 * @param slaDueAt deadline of the review SLA; null unless the application is PENDING or REVIEWING
 * @param overdue true when an open application has passed {@code slaDueAt}
 * @param assignee staff member currently reviewing the application, if claimed
 * @param lastReviewer staff member who made the latest decision, kept after the claim ends
 */
public record AdminOrganizerApplicationSummaryResponse(
    UUID id,
    VerificationStatus status,
    OrganizationType orgType,
    String legalName,
    String displayName,
    String taxCode,
    String contactEmail,
    Instant submittedAt,
    Instant slaDueAt,
    boolean overdue,
    Reviewer assignee,
    Instant claimedAt,
    Reviewer lastReviewer,
    Instant supplementDeadlineAt,
    Instant updatedAt) {

  /** A platform staff member shown by id and display name. */
  public record Reviewer(UUID accountId, String name) {}
}
