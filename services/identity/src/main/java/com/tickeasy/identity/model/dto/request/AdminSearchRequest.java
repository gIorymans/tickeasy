package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Admin quick search ({@code ?q=&limit=}). A UUID term matches record ids exactly; any other term
 * matches account emails, organization names and tax code prefixes.
 *
 * @param limit items per result type, 5 when omitted
 */
public record AdminSearchRequest(
    @NotBlank(message = "ADMIN_SEARCH_QUERY_INVALID")
        @Size(max = 100, message = "ADMIN_SEARCH_QUERY_INVALID")
        String q,
    @Min(value = 1, message = "ADMIN_SEARCH_LIMIT_INVALID")
        @Max(value = 20, message = "ADMIN_SEARCH_LIMIT_INVALID")
        Integer limit) {}
