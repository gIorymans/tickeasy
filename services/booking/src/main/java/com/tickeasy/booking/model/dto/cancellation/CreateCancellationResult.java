package com.tickeasy.booking.model.dto.cancellation;

public record CreateCancellationResult(
    OrderCancellationResponse cancellation, boolean completedImmediately) {}
