package com.tickeasy.payment.provider;

import java.time.Instant;
import java.util.UUID;

public record ProviderRefundRequest(
    UUID refundId,
    UUID paymentTransactionId,
    UUID orderId,
    String providerTransId,
    long refundAmount,
    String currency,
    String idempotencyKey,
    String description,
    Instant refundCreatedAt) {}
