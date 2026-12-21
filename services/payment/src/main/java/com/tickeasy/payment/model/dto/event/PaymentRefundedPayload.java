package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

/** Payload of {@code PAYMENT_REFUNDED} v1 (event-contracts/schemas/payment/payment-refunded.v1). */
public record PaymentRefundedPayload(
    UUID refundId,
    UUID paymentTransactionId,
    UUID orderId,
    UUID buyerAccountId,
    String sourceType,
    String reasonType,
    String provider,
    String providerRefundId,
    long refundAmount,
    long gatewayFeeAmount,
    String feeConfigVersion,
    String currency,
    Instant completedAt) {}
