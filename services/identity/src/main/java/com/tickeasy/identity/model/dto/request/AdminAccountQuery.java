package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Optional filters of the admin account list; deleted accounts are never listed.
 *
 * @param status {@code ACTIVE}, {@code INACTIVE} or {@code LOCKED}
 * @param q substring of email, display name or full name
 * @param sort {@code createdAt} or {@code name}; a leading {@code -} sorts descending and no prefix
 *     ascending. Defaults to {@code -createdAt}, newest first.
 */
public record AdminAccountQuery(
    @Pattern(regexp = "ACTIVE|INACTIVE|LOCKED", message = "ADMIN_ACCOUNT_STATUS_FILTER_INVALID")
        String status,
    @Size(max = 100, message = "ADMIN_ACCOUNT_SEARCH_QUERY_INVALID") String q,
    @Pattern(regexp = "-?(createdAt|name)", message = "ADMIN_ACCOUNT_SORT_INVALID") String sort) {}
