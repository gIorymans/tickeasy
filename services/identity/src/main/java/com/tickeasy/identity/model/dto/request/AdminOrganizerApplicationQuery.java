package com.tickeasy.identity.model.dto.request;

import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.ReviewAssigneeFilter;
import com.tickeasy.identity.model.enums.VerificationStatus;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import org.springframework.format.annotation.DateTimeFormat;

/**
 * Optional filters of the organizer application queue; every filter left out matches all submitted
 * applications. Draft applications are never listed.
 *
 * @param q substring of legal name, display name or contact email, or prefix of the tax code
 * @param sort {@code submittedAt} (default, oldest first) or {@code legalName}; a leading {@code -}
 *     sorts descending
 */
public record AdminOrganizerApplicationQuery(
    VerificationStatus status,
    @Size(max = 100, message = "ADMIN_ORG_APP_SEARCH_QUERY_INVALID") String q,
    OrganizationType orgType,
    ReviewAssigneeFilter assignee,
    /** Inclusive lower bound of {@code submittedAt}, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant submittedFrom,
    /** Exclusive upper bound of {@code submittedAt}, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant submittedTo,
    @Pattern(regexp = "-?(submittedAt|legalName)", message = "ADMIN_ORG_APP_SORT_INVALID")
        String sort) {}
