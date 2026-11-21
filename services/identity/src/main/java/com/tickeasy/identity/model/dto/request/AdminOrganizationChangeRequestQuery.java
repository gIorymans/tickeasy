package com.tickeasy.identity.model.dto.request;

import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ReviewAssigneeFilter;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;

/**
 * Optional filters of the legal change queue; every filter left out matches all legal and payout
 * change requests. Closure requests are not listed here.
 *
 * @param q substring of the organization's legal or display name, or prefix of its tax code
 * @param sort {@code submittedAt} (default, oldest first, which is also SLA order); a leading
 *     {@code -} sorts descending
 */
public record AdminOrganizationChangeRequestQuery(
    ChangeRequestStatus status,
    @Size(max = 100, message = "ADMIN_ORG_CHANGE_SEARCH_QUERY_INVALID") String q,
    UUID organizationId,
    ReviewAssigneeFilter assignee,
    /** Inclusive lower bound of the submission time, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant submittedFrom,
    /** Exclusive upper bound of the submission time, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant submittedTo,
    @Pattern(regexp = "-?submittedAt", message = "ADMIN_ORG_CHANGE_SORT_INVALID") String sort) {}
