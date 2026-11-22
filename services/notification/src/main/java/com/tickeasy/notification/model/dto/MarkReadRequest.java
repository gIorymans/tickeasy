package com.tickeasy.notification.model.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;

/** Read receipt; the only accepted value is {@code true} because reads cannot be undone. */
public record MarkReadRequest(
    @NotNull(message = "NOTIFICATION_READ_VALUE_INVALID")
        @AssertTrue(message = "NOTIFICATION_READ_VALUE_INVALID")
        Boolean read) {}
