package com.tickeasy.common.util;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public final class BusinessDays {

  public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

  private BusinessDays() {}

  public static Instant plus(Instant from, int businessDays) {
    return shift(from, businessDays);
  }

  public static Instant minus(Instant from, int businessDays) {
    return shift(from, -businessDays);
  }

  public static Instant shift(Instant from, int businessDays) {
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
