package com.tickeasy.analytics.model.dto.settlement;

import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminSettlementDetailResponse(
    UUID id,
    String settlementNumber,
    UUID eventId,
    String eventNameVi,
    String eventNameEn,
    UUID orgId,
    String organizerName,
    String status,
    String currency,
    long grossAmount,
    long discountAmount,
    long organizerDiscountAmount,
    long platformDiscountAmount,
    long platformSubsidyAmount,
    long platformFeeAmount,
    long gatewayFeeAmount,
    long refundedAmount,
    long organizerReceivableAmount,
    long organizerLiabilityAmount,
    long orgNetAmount,
    long debtAmount,
    long paidAmount,
    long remainingPayoutAmount,
    UUID approvedBy,
    Instant approvedAt,
    Instant calculatedAt,
    Instant payoutDueAt,
    Instant lastSessionEndsAt,
    String onHoldReason,
    Instant createdAt,
    List<AdminSettlementLineResponse> lines,
    List<AdminSettlementHoldResponse> holds,
    List<AdminSettlementPayoutResponse> payouts,
    List<AdminSettlementRevocationResponse> approvalRevocations,
    List<AdminSettlementNoteResponse> notes,
    AdminDebtSummaryResponse debt) {}
