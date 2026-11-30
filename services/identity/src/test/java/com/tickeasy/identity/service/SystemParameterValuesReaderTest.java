package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.entry;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.identity.model.entity.SystemParameter;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.SystemParameterRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class SystemParameterValuesReaderTest {

  private final Map<String, SystemParameter> rows = new LinkedHashMap<>();

  private SystemParameterRepository repository;
  private SystemParameterValuesReader reader;

  @BeforeEach
  void setUp() {
    rows.clear();
    repository = mock(SystemParameterRepository.class);
    when(repository.findByParameterGroup(anyString()))
        .thenAnswer(invocation -> storedRows(invocation.getArgument(0)));
    reader = new SystemParameterValuesReader(repository);
  }

  @Test
  @DisplayName("Empty database falls back to the default of every key in the group")
  void emptyDatabaseUsesDefaults() {
    assertThat(reader.read(SystemParameterGroup.REVIEW))
        .containsExactly(
            entry("organizerApplicationSlaBusinessDays", 2),
            entry("supplementDeadlineDays", 14),
            entry("supplementReminderDays", 3),
            entry("invitationExpiryDays", 7));
  }

  @Test
  @DisplayName("Stored rows override defaults and keep the definition order")
  void storedRowsOverrideDefaults() {
    rows.put("supplementDeadlineDays", row("supplementDeadlineDays", 20));

    assertThat(reader.read(SystemParameterGroup.REVIEW))
        .containsExactly(
            entry("organizerApplicationSlaBusinessDays", 2),
            entry("supplementDeadlineDays", 20),
            entry("supplementReminderDays", 3),
            entry("invitationExpiryDays", 7));
  }

  @Test
  @DisplayName("Repeated reads inside the cache window query the database once")
  void repeatedReadsQueryOnce() {
    reader.read(SystemParameterGroup.REVIEW);
    reader.read(SystemParameterGroup.REVIEW);
    reader.readInt(SystemParameterGroup.REVIEW, "invitationExpiryDays");

    verify(repository, times(1)).findByParameterGroup("review");
  }

  @Test
  @DisplayName("Invalidation makes the next read see a newly stored value")
  void invalidationRefreshesTheNextRead() {
    assertThat(reader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays")).isEqualTo(14);
    rows.put("supplementDeadlineDays", row("supplementDeadlineDays", 10));

    assertThat(reader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays")).isEqualTo(14);

    reader.invalidate(SystemParameterGroup.REVIEW);

    assertThat(reader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays")).isEqualTo(10);
    verify(repository, times(2)).findByParameterGroup("review");
  }

  @Test
  @DisplayName("A cached group is read from the database again once the sixty second window ends")
  void cacheExpiresAfterWindow() {
    TestClock clock = new TestClock(Instant.parse("2026-11-30T02:00:00Z"));
    SystemParameterValuesReader timedReader = new SystemParameterValuesReader(repository, clock);
    timedReader.read(SystemParameterGroup.REVIEW);
    timedReader.read(SystemParameterGroup.REVIEW);
    verify(repository, times(1)).findByParameterGroup("review");

    rows.put("supplementDeadlineDays", row("supplementDeadlineDays", 10));
    clock.advance(Duration.ofSeconds(61));

    assertThat(timedReader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays"))
        .isEqualTo(10);
    verify(repository, times(2)).findByParameterGroup("review");
  }

  @Test
  @DisplayName("A key outside the group definition is a programming error")
  void unknownKeyFailsFast() {
    assertThatThrownBy(() -> reader.readInt(SystemParameterGroup.REVIEW, "unknownKey"))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("unknownKey");
  }

  private List<SystemParameter> storedRows(String group) {
    return rows.values().stream().filter(row -> group.equals(row.getParameterGroup())).toList();
  }

  private SystemParameter row(String key, int value) {
    return SystemParameter.builder()
        .id(UUID.randomUUID())
        .parameterGroup("review")
        .parameterKey(key)
        .value(value)
        .build();
  }

  private static final class TestClock extends Clock {

    private Instant current;

    private TestClock(Instant current) {
      this.current = current;
    }

    private void advance(Duration amount) {
      current = current.plus(amount);
    }

    @Override
    public ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
      return this;
    }

    @Override
    public Instant instant() {
      return current;
    }
  }
}
