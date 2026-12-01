package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.model.entity.Settlement;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class SettlementCsvFormatter {

  private static final String UTF8_BOM = "\uFEFF";
  private static final String HEADER =
      "settlementId,settlementNumber,eventNameVi,eventNameEn,organizerName,eventId,orgId,status,"
          + "currency,grossAmount,discountAmount,"
          + "platformFeeAmount,gatewayFeeAmount,refundedAmount,organizerReceivableAmount,"
          + "organizerLiabilityAmount,orgNetAmount,debtAmount,paidAmount,remainingPayoutAmount,"
          + "calculatedAt,approvedAt,payoutDueAt,createdAt";

  private SettlementCsvFormatter() {}

  public static byte[] format(List<Settlement> settlements, Map<UUID, Long> paidBySettlementId) {
    StringBuilder builder = new StringBuilder();
    builder.append(UTF8_BOM).append(HEADER).append('\n');
    for (Settlement settlement : settlements) {
      long paidAmount = paidBySettlementId.getOrDefault(settlement.getId(), 0L);
      long remaining = Math.max(settlement.getOrgNetAmount() - paidAmount, 0L);
      builder
          .append(csvCell(settlement.getId()))
          .append(',')
          .append(csvCell(settlement.getSettlementNumber()))
          .append(',')
          .append(csvCell(settlement.getEventNameVi()))
          .append(',')
          .append(csvCell(settlement.getEventNameEn()))
          .append(',')
          .append(csvCell(settlement.getOrganizerName()))
          .append(',')
          .append(csvCell(settlement.getEventId()))
          .append(',')
          .append(csvCell(settlement.getOrgId()))
          .append(',')
          .append(csvCell(settlement.getStatus().name()))
          .append(',')
          .append(csvCell(settlement.getCurrency() == null ? "VND" : settlement.getCurrency()))
          .append(',')
          .append(settlement.getGrossAmount())
          .append(',')
          .append(settlement.getDiscountAmount())
          .append(',')
          .append(settlement.getPlatformFeeAmount())
          .append(',')
          .append(settlement.getGatewayFeeAmount())
          .append(',')
          .append(settlement.getRefundedAmount())
          .append(',')
          .append(settlement.getOrganizerReceivableAmount())
          .append(',')
          .append(settlement.getOrganizerLiabilityAmount())
          .append(',')
          .append(settlement.getOrgNetAmount())
          .append(',')
          .append(settlement.getDebtAmount())
          .append(',')
          .append(paidAmount)
          .append(',')
          .append(remaining)
          .append(',')
          .append(csvCell(settlement.getCalculatedAt()))
          .append(',')
          .append(csvCell(settlement.getFinalizedAt()))
          .append(',')
          .append(csvCell(settlement.getPayoutDueAt()))
          .append(',')
          .append(csvCell(settlement.getCreatedAt()))
          .append('\n');
    }
    return builder.toString().getBytes(StandardCharsets.UTF_8);
  }

  private static String csvCell(UUID value) {
    return value == null ? "" : csvCell(value.toString());
  }

  private static String csvCell(Instant value) {
    return value == null ? "" : csvCell(value.toString());
  }

  private static String csvCell(String raw) {
    if (raw == null) {
      return "";
    }
    String safe = raw;
    if (!safe.isEmpty()) {
      char first = safe.charAt(0);
      if (first == '='
          || first == '+'
          || first == '-'
          || first == '@'
          || first == '\t'
          || first == '\r') {
        safe = "'" + safe;
      }
    }
    boolean needsQuotes =
        safe.indexOf(',') >= 0
            || safe.indexOf('"') >= 0
            || safe.indexOf('\n') >= 0
            || safe.indexOf('\r') >= 0;
    if (!needsQuotes) {
      return safe;
    }
    return '"' + safe.replace("\"", "\"\"") + '"';
  }
}
