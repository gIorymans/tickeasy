package com.tickeasy.analytics.model.dto.debt;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminDebtDetailResponse(
    UUID id,
    UUID settlementId,
    String settlementNumber,
    UUID orgId,
    String organizerName,
    UUID eventId,
    String eventNameVi,
    String eventNameEn,
    long amount,
    String currency,
    String reason,
    String status,
    long verifiedAmount,
    long remainingAmount,
    Instant createdAt,
    Instant settledAt,
    String note,
    List<AdminDebtPaymentResponse> payments) {}
