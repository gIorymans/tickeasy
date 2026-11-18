package com.tickeasy.booking.model.dto.payment;

import java.time.Instant;
import java.util.UUID;

/** Payment session returned by Payment CreatePaymentSession; empty strings are mapped to null. */
public record PaymentSessionResult(
    UUID paymentTransactionId,
    String provider,
    String status,
    String payUrl,
    String qrCodeUrl,
    String deeplink,
    Instant expiresAt) {}
