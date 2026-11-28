package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundSupersededPayload(
    UUID refundId,
    UUID orderId,
    UUID orderCancellationId,
    UUID supersededByRefundId,
    UUID refundRequestId,
    Instant supersededAt) {}
