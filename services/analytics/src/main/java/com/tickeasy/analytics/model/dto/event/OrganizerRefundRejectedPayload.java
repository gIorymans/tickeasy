package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Fields of {@code ORGANIZER_REFUND_REJECTED} v1 that Analytics needs to release the settlement
 * hold of the rejected request (organizer-refund-request-flow.md). Session scope, reviewer and
 * reason are not needed and are ignored.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OrganizerRefundRejectedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundRequestId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId) {}
