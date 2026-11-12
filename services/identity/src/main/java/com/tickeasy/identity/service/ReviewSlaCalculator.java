package com.tickeasy.identity.service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Review SLA of organizer applications and change requests: a configurable number of business days
 * from the latest submission (account-authorization-business.md 3.2). Business days are Monday to
 * Friday in Vietnam time; public holidays are not excluded yet.
 */
@Component
public class ReviewSlaCalculator {

  private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

  private final int slaBusinessDays;

  public ReviewSlaCalculator(
      @Value("${tickeasy.admin.review-sla-business-days:2}") int slaBusinessDays) {
    this.slaBusinessDays = slaBusinessDays;
  }

  public int slaBusinessDays() {
    return slaBusinessDays;
  }

  /** Instant by which a record submitted at {@code submittedAt} must be decided. */
  public Instant dueAt(Instant submittedAt) {
    return shiftBusinessDays(submittedAt, slaBusinessDays);
  }

  /** Records submitted before the returned instant have waited longer than the SLA. */
  public Instant overdueBefore(Instant now) {
    return shiftBusinessDays(now, -slaBusinessDays);
  }

  /** Walks day by day in Vietnam time, counting only Monday to Friday. */
  private Instant shiftBusinessDays(Instant from, int businessDays) {
    ZonedDateTime cursor = from.atZone(BUSINESS_ZONE);
    int step = businessDays >= 0 ? 1 : -1;
    int remaining = Math.abs(businessDays);
    while (remaining > 0) {
      cursor = cursor.plusDays(step);
      DayOfWeek day = cursor.getDayOfWeek();
      if (day != DayOfWeek.SATURDAY && day != DayOfWeek.SUNDAY) {
        remaining--;
      }
    }
    return cursor.toInstant();
  }
}
