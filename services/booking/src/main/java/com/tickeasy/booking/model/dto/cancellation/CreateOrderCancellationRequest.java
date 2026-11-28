package com.tickeasy.booking.model.dto.cancellation;

import jakarta.validation.constraints.Size;

public record CreateOrderCancellationRequest(
    @Size(max = 255, message = "VALIDATION_ERROR") String reason) {}
