package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationSuspensionStatus;
import com.tickeasy.identity.model.enums.SagaStepStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * One suspension and the progress of its saga.
 *
 * @param salesPauseStatus PENDING until Catalog confirms it paused the events on sale
 * @param salesPausedEventCount events Catalog paused; null until confirmed
 * @param liftedReason reason, actor and time of the reactivation; null while in force
 * @param salesResumeStatus null while in force; PENDING until Catalog confirms it resumed the
 *     events this suspension had paused
 */
public record AdminOrganizationSuspensionResponse(
    UUID suspensionId,
    OrganizationSuspensionStatus status,
    String reason,
    AdminOrganizationPersonResponse suspendedBy,
    Instant suspendedAt,
    SagaStepStatus salesPauseStatus,
    Integer salesPausedEventCount,
    Instant salesPausedAt,
    String liftedReason,
    AdminOrganizationPersonResponse liftedBy,
    Instant liftedAt,
    SagaStepStatus salesResumeStatus,
    Integer salesResumedEventCount,
    Instant salesResumedAt) {}
