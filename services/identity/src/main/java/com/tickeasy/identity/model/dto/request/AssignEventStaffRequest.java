package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * Assigns an organization member to an event.
 *
 * @param memberId membership id of the member, as listed by the organization members API
 */
public record AssignEventStaffRequest(
    @NotNull(message = "ORG_EVENT_STAFF_MEMBER_ID_INVALID") UUID memberId) {}
