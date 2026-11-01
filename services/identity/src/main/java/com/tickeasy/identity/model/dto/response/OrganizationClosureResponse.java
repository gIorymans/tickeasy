package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import java.time.Instant;
import java.util.UUID;

/** Response returned when an organization closure request is submitted. */
public record OrganizationClosureResponse(
    UUID requestId,
    UUID organizationId,
    ChangeRequestType requestType,
    ChangeRequestStatus status,
    Instant createdAt) {}
