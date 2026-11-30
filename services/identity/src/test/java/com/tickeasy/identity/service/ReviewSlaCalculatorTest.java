package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.SystemParameterRepository;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ReviewSlaCalculatorTest {

  private static final ZoneId ICT = ZoneId.of("Asia/Ho_Chi_Minh");

  private SystemParameterValuesReader valuesReader;
  private ReviewSlaCalculator calculator;

  @BeforeEach
  void setUp() {
    valuesReader = mock(SystemParameterValuesReader.class);
    calculator = new ReviewSlaCalculator(valuesReader);
  }

  @Test
  @DisplayName("An empty parameter table yields the documented two business days")
  void emptyTableYieldsDefaultSla() {
    SystemParameterRepository repository = mock(SystemParameterRepository.class);
    when(repository.findByParameterGroup(anyString())).thenReturn(List.of());
    ReviewSlaCalculator defaultsCalculator =
        new ReviewSlaCalculator(new SystemParameterValuesReader(repository));

    assertThat(defaultsCalculator.slaBusinessDays()).isEqualTo(2);
  }

  @Test
  @DisplayName("Two business days from Friday 27/11 09:00 ICT skip the weekend")
  void dueAtSkipsWeekend() {
    givenSlaBusinessDays(2);

    assertThat(calculator.dueAt(at(2026, 11, 27, 9))).isEqualTo(at(2026, 12, 1, 9));
  }

  @Test
  @DisplayName("Overdue threshold moves back by the same number of business days")
  void overdueBeforeSkipsWeekend() {
    givenSlaBusinessDays(2);

    assertThat(calculator.overdueBefore(at(2026, 12, 1, 9))).isEqualTo(at(2026, 11, 27, 9));
  }

  @Test
  @DisplayName("A raised SLA moves the due date of every waiting record on the next read")
  void raisedSlaMovesDueDateOfWaitingRecords() {
    givenSlaBusinessDays(2);
    Instant submittedAt = at(2026, 11, 27, 9);
    Instant previousDueAt = calculator.dueAt(submittedAt);

    givenSlaBusinessDays(3);

    assertThat(calculator.slaBusinessDays()).isEqualTo(3);
    assertThat(calculator.dueAt(submittedAt)).isEqualTo(at(2026, 12, 2, 9));
    assertThat(previousDueAt).isEqualTo(at(2026, 12, 1, 9));
  }

  @Test
  @DisplayName("The overdue threshold follows the new SLA on the next read")
  void overdueThresholdFollowsRaisedSla() {
    givenSlaBusinessDays(2);
    Instant now = at(2026, 12, 2, 9);
    Instant previousOverdueBefore = calculator.overdueBefore(now);

    givenSlaBusinessDays(3);

    assertThat(previousOverdueBefore).isEqualTo(at(2026, 11, 30, 9));
    assertThat(calculator.overdueBefore(now)).isEqualTo(at(2026, 11, 27, 9));
  }

  private void givenSlaBusinessDays(int businessDays) {
    when(valuesReader.readInt(SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
        .thenReturn(businessDays);
  }

  private static Instant at(int year, int month, int day, int hour) {
    return ZonedDateTime.of(year, month, day, hour, 0, 0, 0, ICT).toInstant();
  }
}
