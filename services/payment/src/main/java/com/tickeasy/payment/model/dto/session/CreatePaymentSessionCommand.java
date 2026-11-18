package com.tickeasy.payment.model.dto.session;

import java.time.Instant;
import java.util.UUID;

/** Validated CreatePaymentSession request; amounts are VND integers. */
public record CreatePaymentSessionCommand(
    UUID orderId,
    UUID buyerAccountId,
    String methodCode,
    long amount,
    String currency,
    Instant expiresAt,
    String orderInfo,
    String idempotencyKey) {}
