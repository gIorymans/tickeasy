package com.tickeasy.identity.model.dto.request;

import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Optional filters of the admin organization list; every filter left out matches all approved
 * organizations (ACTIVE, SUSPENDED or CLOSED).
 *
 * @param q substring of legal name or display name, or prefix of the tax code
 * @param sort {@code legalName} (default) or {@code createdAt}; a leading {@code -} sorts
 *     descending
 */
public record AdminOrganizationQuery(
    OrganizationStatus status,
    @Size(max = 100, message = "ADMIN_ORG_SEARCH_QUERY_INVALID") String q,
    OrganizationType orgType,
    @Pattern(regexp = "-?(legalName|createdAt)", message = "ADMIN_ORG_SORT_INVALID") String sort) {}
