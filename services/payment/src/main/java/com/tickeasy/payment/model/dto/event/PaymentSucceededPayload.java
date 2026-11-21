package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

/** Payload of PAYMENT_SUCCEEDED v1 (event-contracts/schemas/payment/payment-succeeded.v1). */
public record PaymentSucceededPayload(
    UUID paymentTransactionId,
    UUID orderId,
    UUID buyerAccountId,
    String provider,
    String providerTransId,
    long amount,
    int gatewayFeeRateBp,
    long gatewayFeeAmount,
    String feeConfigVersion,
    String currency,
    Instant paidAt) {}
