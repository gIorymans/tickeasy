package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.AccountStatus;
import java.util.List;
import java.util.Map;

/**
 * Page of accounts in the shape of {@code PageResponse}, plus the per-status counts of the accounts
 * matching {@code q}, which feed the status tabs.
 */
public record AdminAccountListResponse(
    List<AdminAccountSummaryResponse> content,
    int page,
    int size,
    long totalElements,
    int totalPages,
    Map<AccountStatus, Long> countsByStatus) {}
