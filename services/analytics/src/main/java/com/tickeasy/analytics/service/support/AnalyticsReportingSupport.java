package com.tickeasy.analytics.service.support;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.validation.Patterns;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

public final class AnalyticsReportingSupport {

  public static final String CURRENCY = "VND";
  public static final int DEFAULT_RANGE_DAYS = 30;
  public static final int MAX_RANGE_DAYS = 366;

  private AnalyticsReportingSupport() {}

  public static DateRange resolveDateRange(LocalDate from, LocalDate to, Clock clock) {
    LocalDate today = LocalDate.now(clock.withZone(ZoneOffset.UTC));
    LocalDate effectiveTo = to != null ? to : today;
    LocalDate effectiveFrom = from != null ? from : effectiveTo.minusDays(DEFAULT_RANGE_DAYS - 1L);
    if (effectiveFrom.isAfter(effectiveTo)) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR, "from must not be after to");
    }
    long days = ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) + 1L;
    if (days > MAX_RANGE_DAYS) {
      throw new BusinessException(
          ErrorCode.VALIDATION_ERROR, "Date range must not exceed 366 days");
    }
    LocalDate previousTo = effectiveFrom.minusDays(1L);
    LocalDate previousFrom = previousTo.minusDays(days - 1L);
    return new DateRange(effectiveFrom, effectiveTo, previousFrom, previousTo, (int) days);
  }

  public static UUID parseOptionalUuid(String raw, String fieldName) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String trimmed = raw.trim();
    if (!trimmed.matches(Patterns.UUID)) {
      throw new BusinessException(
          ErrorCode.VALIDATION_ERROR, fieldName + " must be a canonical UUID");
    }
    return UUID.fromString(trimmed);
  }

  public static double calculateCheckinRatePercent(int checkedInTickets, int totalTickets) {
    if (totalTickets <= 0 || checkedInTickets <= 0) {
      return 0.0d;
    }
    return BigDecimal.valueOf(checkedInTickets)
        .multiply(BigDecimal.valueOf(100))
        .divide(BigDecimal.valueOf(totalTickets), 2, RoundingMode.HALF_UP)
        .doubleValue();
  }

  public static int nonNullInt(Integer value) {
    return value == null ? 0 : value;
  }

  public static long nonNullLong(Long value) {
    return value == null ? 0L : value;
  }

  public record DateRange(
      LocalDate from, LocalDate to, LocalDate previousFrom, LocalDate previousTo, int days) {}
}
