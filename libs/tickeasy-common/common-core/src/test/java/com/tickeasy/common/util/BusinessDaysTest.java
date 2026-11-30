package com.tickeasy.common.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class BusinessDaysTest {

  private static final Instant FRIDAY_10H_ICT =
      LocalDateTime.of(2026, 11, 27, 10, 0).toInstant(ZoneOffset.ofHours(7));
  private static final Instant MONDAY_10H_ICT =
      LocalDateTime.of(2026, 11, 30, 10, 0).toInstant(ZoneOffset.ofHours(7));

  @Test
  @DisplayName("Friday plus two business days lands on Tuesday morning in Vietnam time")
  void addsAcrossWeekend() {
    Instant result = BusinessDays.plus(FRIDAY_10H_ICT, 2);

    assertThat(result)
        .isEqualTo(LocalDateTime.of(2026, 12, 1, 10, 0).toInstant(ZoneOffset.ofHours(7)));
    assertThat(BusinessDays.shift(FRIDAY_10H_ICT, 1))
        .isEqualTo(LocalDateTime.of(2026, 11, 30, 10, 0).toInstant(ZoneOffset.ofHours(7)));
  }

  @Test
  @DisplayName("Friday plus three business days lands on the following Wednesday")
  void fridayPlusThreeBusinessDaysLandsOnWednesday() {
    Instant friday = LocalDateTime.of(2025, 11, 21, 10, 0).toInstant(ZoneOffset.ofHours(7));

    Instant result = BusinessDays.plus(friday, 3);

    assertThat(result)
        .isEqualTo(LocalDateTime.of(2025, 11, 26, 10, 0).toInstant(ZoneOffset.ofHours(7)));
  }

  @Test
  @DisplayName("Negative shift walks back over the weekend")
  void subtractsAcrossWeekend() {
    assertThat(BusinessDays.minus(MONDAY_10H_ICT, 1)).isEqualTo(FRIDAY_10H_ICT);
    assertThat(BusinessDays.minus(MONDAY_10H_ICT, 2))
        .isEqualTo(LocalDateTime.of(2026, 11, 26, 10, 0).toInstant(ZoneOffset.ofHours(7)));
  }

  @Test
  @DisplayName("Zero business days returns the same instant")
  void zeroKeepsInstant() {
    assertThat(BusinessDays.shift(MONDAY_10H_ICT, 0)).isEqualTo(MONDAY_10H_ICT);
  }

  @Test
  @DisplayName("Shifting an evening instant keeps the Vietnam local time of day")
  void keepsTimeOfDay() {
    Instant fridayEvening = LocalDateTime.of(2026, 11, 27, 23, 30).toInstant(ZoneOffset.ofHours(7));

    Instant result = BusinessDays.plus(fridayEvening, 1);

    assertThat(result)
        .isEqualTo(LocalDateTime.of(2026, 11, 30, 23, 30).toInstant(ZoneOffset.ofHours(7)));
  }

  @Test
  @DisplayName("A Saturday start still counts from the following business day")
  void weekendsAreSkipped() {
    Instant saturday = LocalDateTime.of(2026, 11, 28, 9, 0).toInstant(ZoneOffset.ofHours(7));

    assertThat(BusinessDays.plus(saturday, 1))
        .isEqualTo(LocalDateTime.of(2026, 11, 30, 9, 0).toInstant(ZoneOffset.ofHours(7)));
  }
}
