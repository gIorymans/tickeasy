package com.tickeasy.booking.model.dto.cancellation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CancellationQuoteResponse(
    UUID orderId,
    boolean isCancellable,
    String blockedReason,
    long refundBaseAmount,
    int refundRateBp,
    long refundAmount,
    long retainedAmount,
    Integer appliedMinHoursBeforeSession,
    NextTier nextTier,
    AppliedVoucher voucher,
    List<QuoteTicket> tickets,
    Instant evaluatedAt) {

  public record NextTier(Instant startsAt, int refundRateBp) {}

  public record AppliedVoucher(String code, long discountAmount) {}

  public record QuoteTicket(
      UUID orderItemId,
      UUID ticketTypeId,
      String ticketClassName,
      String seatLabel,
      long paidPrice,
      UUID ticketId,
      String ticketStatus) {}
}
