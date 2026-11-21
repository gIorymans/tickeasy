package com.tickeasy.booking.model.dto.order;

import java.time.Instant;
import java.util.UUID;

/**
 * Payment session the buyer is sent to. The redirect back from the provider is never proof of
 * payment: the client polls the order until it is {@code PAID} or {@code CANCELLED}.
 *
 * @param provider {@code MOMO}, {@code VNPAY} or {@code FAKE_PROVIDER}
 * @param status {@code PENDING} for a new or reused session
 * @param qrCodeUrl null when the provider has no QR code
 * @param deeplink null when the provider has no app link
 * @param expiresAt the link stops working at this time, never later than the order
 */
public record PaymentSessionResponse(
    UUID orderId,
    UUID paymentTransactionId,
    String methodCode,
    String provider,
    String status,
    String payUrl,
    String qrCodeUrl,
    String deeplink,
    long amount,
    String currency,
    Instant expiresAt) {}
