package com.tickeasy.analytics.organizer.dto.settlement;

import java.time.Instant;
import java.util.UUID;

/** A confirmed transfer to the organizer. The encrypted account number is never returned. */
public record SettlementPayoutResponse(
    UUID id,
    long amount,
    String currency,
    String bankCode,
    String bankAccountHolder,
    String bankTransRef,
    Instant paidAt) {}
