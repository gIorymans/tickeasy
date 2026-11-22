package com.tickeasy.payment.provider;

import java.time.Instant;
import java.util.UUID;

/**
 * Data a gateway needs to create a payment link; amounts are VND integers.
 *
 * @param createdAt creation time of the payment transaction, for gateways whose order reference
 *     embeds a date and must be rebuilt the same way when querying
 */
public record ProviderSessionRequest(
    UUID paymentTransactionId,
    UUID orderId,
    String methodCode,
    long amount,
    String currency,
    Instant expiresAt,
    String orderInfo,
    Instant createdAt) {}
