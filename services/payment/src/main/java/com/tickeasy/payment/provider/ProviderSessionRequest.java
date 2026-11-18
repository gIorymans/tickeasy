package com.tickeasy.payment.provider;

import java.time.Instant;
import java.util.UUID;

/** Data a gateway needs to create a payment link; amounts are VND integers. */
public record ProviderSessionRequest(
    UUID paymentTransactionId,
    UUID orderId,
    String methodCode,
    long amount,
    String currency,
    Instant expiresAt,
    String orderInfo) {}
