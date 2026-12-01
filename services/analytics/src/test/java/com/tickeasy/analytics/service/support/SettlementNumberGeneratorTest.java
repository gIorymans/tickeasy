package com.tickeasy.analytics.service.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.repository.SettlementRepository;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class SettlementNumberGeneratorTest {

  private final SettlementRepository settlementRepository = mock(SettlementRepository.class);

  @Test
  void formatsMonthInIctAndPadsSequence() {
    when(settlementRepository.nextSettlementNumber()).thenReturn(42L);

    String number =
        new SettlementNumberGenerator(settlementRepository)
            .next(Instant.parse("2026-01-31T18:30:00Z"));

    assertThat(number).isEqualTo("STL-202602-0042");
  }

  @Test
  void keepsSequenceDigitsAboveFour() {
    when(settlementRepository.nextSettlementNumber()).thenReturn(12_345L);

    String number =
        new SettlementNumberGenerator(settlementRepository)
            .next(Instant.parse("2026-12-01T00:00:00Z"));

    assertThat(number).isEqualTo("STL-202612-12345");
  }

  @Test
  void usesCalculatedAtInsteadOfCurrentClock() {
    when(settlementRepository.nextSettlementNumber()).thenReturn(7L);

    String number =
        new SettlementNumberGenerator(settlementRepository)
            .next(Instant.parse("2026-03-31T16:59:59Z"));

    assertThat(number).isEqualTo("STL-202603-0007");
  }
}
