package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse.Reviewer;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.OrganizationChangeType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * One row of the legal change queue, also returned by every review action.
 *
 * @param changeType what the request touches, derived from {@code changedFields}
 * @param changedFields fields whose proposed value differs from the organization's current data
 * @param legalName the organization's legal name currently in effect
 * @param slaDueAt deadline of the review SLA; null unless the request is PENDING or REVIEWING
 * @param overdue true when an open request has passed {@code slaDueAt}
 * @param assignee staff member currently reviewing the request, if claimed
 * @param lastReviewer staff member who made the latest decision, kept after the claim ends
 */
public record AdminOrganizationChangeRequestSummaryResponse(
    UUID id,
    ChangeRequestStatus status,
    OrganizationChangeType changeType,
    List<String> changedFields,
    UUID organizationId,
    String legalName,
    String displayName,
    String taxCode,
    Reviewer requester,
    Instant submittedAt,
    Instant slaDueAt,
    boolean overdue,
    Reviewer assignee,
    Instant claimedAt,
    Reviewer lastReviewer,
    Instant supplementDeadlineAt,
    Instant updatedAt) {}
