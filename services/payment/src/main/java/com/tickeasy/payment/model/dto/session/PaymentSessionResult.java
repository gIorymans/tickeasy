package com.tickeasy.payment.model.dto.session;

import java.time.Instant;
import java.util.UUID;

/** Payment session handed back to Booking; qrCodeUrl and deeplink are null when not offered. */
public record PaymentSessionResult(
    UUID paymentTransactionId,
    String provider,
    String status,
    String payUrl,
    String qrCodeUrl,
    String deeplink,
    Instant expiresAt) {}
