package com.tickeasy.analytics.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class SettlementParameterValuesReaderTest {

  private static final Instant UPDATED_AT = Instant.parse("2026-11-30T10:00:00Z");

  private SystemParameterRepository repository;
  private SettlementParameterValuesReader reader;

  @BeforeEach
  void setUp() {
    repository = mock(SystemParameterRepository.class);
    reader = new SettlementParameterValuesReader(repository);
  }

  @Test
  @DisplayName("readFallsBackToDefinitionsWhenNoRowIsStored")
  void readFallsBackToDefinitionsWhenNoRowIsStored() {
    when(repository.findByParameterGroup("settlement")).thenReturn(List.of());

    Map<String, Integer> values = reader.read();

    assertThat(values)
        .containsExactly(
            Map.entry(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 3),
            Map.entry(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15));
    assertThat(reader.readInt(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS))
        .isEqualTo(15);
  }

  @Test
  @DisplayName("readMergesStoredRowsOverDefaultsKeepingDefinitionOrder")
  void readMergesStoredRowsOverDefaultsKeepingDefinitionOrder() {
    when(repository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                row(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 20),
                row(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 5)));

    Map<String, Integer> values = reader.read();

    assertThat(values)
        .containsExactly(
            Map.entry(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 5),
            Map.entry(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 20));
  }

  @Test
  @DisplayName("readFallsBackToDefinitionsWhenStoredValuesAreOutOfRange")
  void readFallsBackToDefinitionsWhenStoredValuesAreOutOfRange() {
    when(repository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                row(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, -5),
                row(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 31)));

    Map<String, Integer> values = reader.read();

    assertThat(values)
        .containsExactly(
            Map.entry(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 3),
            Map.entry(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15));
  }

  @Test
  @DisplayName("readSeesStoreChangesImmediatelyBecauseValuesAreNotCached")
  void readSeesStoreChangesImmediatelyBecauseValuesAreNotCached() {
    when(repository.findByParameterGroup("settlement"))
        .thenReturn(List.of(row(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15)))
        .thenReturn(
            List.of(row(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 10)));

    assertThat(reader.readInt(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS))
        .isEqualTo(15);
    assertThat(reader.readInt(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS))
        .isEqualTo(10);
    verify(repository, times(2)).findByParameterGroup("settlement");
  }

  @Test
  @DisplayName("readIntRejectsKeysThatAreNotPartOfTheSettlementGroup")
  void readIntRejectsKeysThatAreNotPartOfTheSettlementGroup() {
    assertThatThrownBy(() -> reader.readInt("settlementAfterDays"))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("settlementAfterDays");
  }

  private static SystemParameter row(String key, int value) {
    return SystemParameter.builder()
        .id(UUID.randomUUID())
        .parameterGroup("settlement")
        .parameterKey(key)
        .value(value)
        .updatedAt(UPDATED_AT)
        .build();
  }
}
