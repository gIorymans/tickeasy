package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Payload of {@code ORDER_AUTO_REFUND_REQUESTED} v1
 * (event-contracts/schemas/order/order-auto-refund-requested.v1).
 *
 * @param idempotencyKey {@code late-payment:{paymentTransactionId}}
 */
public record OrderAutoRefundRequestedPayload(
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    UUID sessionId,
    UUID buyerAccountId,
    UUID paymentTransactionId,
    String providerTransId,
    long refundAmount,
    String currency,
    String reasonType,
    String idempotencyKey,
    Instant requestedAt) {}
