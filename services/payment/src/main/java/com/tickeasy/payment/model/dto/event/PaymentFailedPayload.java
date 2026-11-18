package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

/** Payload of PAYMENT_FAILED v1 (event-contracts/schemas/payment/payment-failed.v1). */
public record PaymentFailedPayload(
    UUID paymentTransactionId,
    UUID orderId,
    UUID buyerAccountId,
    String provider,
    String status,
    String providerTransId,
    String providerResultCode,
    String failureReason,
    long amount,
    String currency,
    Instant failedAt) {}
