package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.entry;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.analytics.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.analytics.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.model.entity.SystemParameterChange;
import com.tickeasy.analytics.repository.SystemParameterChangeRepository;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class AdminSystemParameterServiceImplTest {

  private static final UUID ADMIN_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");

  private final Map<String, SystemParameter> rows = new LinkedHashMap<>();
  private final List<SystemParameterChange> changes = new ArrayList<>();

  private SystemParameterRepository systemParameterRepository;
  private SystemParameterChangeRepository changeRepository;
  private AdminSystemParameterServiceImpl service;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    rows.clear();
    changes.clear();

    systemParameterRepository = mock(SystemParameterRepository.class);
    changeRepository = mock(SystemParameterChangeRepository.class);

    when(systemParameterRepository.findByParameterGroup(anyString()))
        .thenAnswer(invocation -> rowsOf(invocation.getArgument(0)));

    doAnswer(
            invocation -> {
              List<SystemParameter> saved = new ArrayList<>();
              for (SystemParameter row : (Iterable<SystemParameter>) invocation.getArgument(0)) {
                rows.put(row.getParameterKey(), row);
                saved.add(row);
              }
              return saved;
            })
        .when(systemParameterRepository)
        .saveAll(any());

    doAnswer(
            invocation -> {
              for (SystemParameterChange change :
                  (Iterable<SystemParameterChange>) invocation.getArgument(0)) {
                changes.add(change);
              }
              return List.of();
            })
        .when(changeRepository)
        .saveAll(any());

    when(changeRepository.findByParameterGroup(anyString(), any()))
        .thenAnswer(
            invocation -> historyPage(invocation.getArgument(0), invocation.getArgument(1)));

    service = new AdminSystemParameterServiceImpl(systemParameterRepository, changeRepository);
  }

  @Test
  @DisplayName("Empty database returns the settlement defaults")
  void returnsDefaultsWhenNothingStored() {
    SystemParameterGroupResponse response = service.getGroup(ADMIN_ID, "settlement");

    assertThat(response.group()).isEqualTo("settlement");
    assertThat(response.values())
        .containsExactly(
            entry("settlementReminderBusinessDays", 3), entry("payoutDeadlineBusinessDays", 15));
    assertThat(response.updatedAt()).isNull();
    assertThat(response.updatedBy()).isNull();
  }

  @Test
  @DisplayName("Unknown group answers 404")
  void rejectsUnknownGroup() {
    assertThatThrownBy(() -> service.getGroup(ADMIN_ID, "review"))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  @DisplayName("Partial update keeps the other key and records one history row")
  void partialUpdateChangesOnlySubmittedKey() {
    SystemParameterGroupResponse response =
        service.updateGroup(
            ADMIN_ID, "settlement", request(Map.of("settlementReminderBusinessDays", 5)));

    assertThat(response.values())
        .containsEntry("settlementReminderBusinessDays", 5)
        .containsEntry("payoutDeadlineBusinessDays", 15);
    assertThat(response.updatedBy().accountId()).isEqualTo(ADMIN_ID);
    assertThat(response.updatedBy().name()).isNull();

    assertThat(changes).hasSize(1);
    assertThat(changes.getFirst().getPreviousValue()).isNull();
    assertThat(changes.getFirst().getNewValue()).isEqualTo(5);
    assertThat(changes.getFirst().getOccurredAt()).isEqualTo(response.updatedAt());
  }

  @Test
  @DisplayName("Saving the same value twice writes one history row only")
  void unchangedValueDoesNotCreateHistory() {
    service.updateGroup(ADMIN_ID, "settlement", request(Map.of("payoutDeadlineBusinessDays", 20)));
    service.updateGroup(ADMIN_ID, "settlement", request(Map.of("payoutDeadlineBusinessDays", 20)));

    assertThat(changes).hasSize(1);
  }

  @Test
  @DisplayName("Unknown key answers SYSTEM_PARAMETER_KEY_INVALID")
  void rejectsUnknownKey() {
    assertErrorCode(
        () ->
            service.updateGroup(
                ADMIN_ID,
                "settlement",
                request(Map.of("settlementReminderBusinessDays", 4, "x", 1))),
        ErrorCode.SYSTEM_PARAMETER_KEY_INVALID);
  }

  @Test
  @DisplayName("Out of range value answers SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsOutOfRangeValue() {
    assertErrorCode(
        () ->
            service.updateGroup(
                ADMIN_ID, "settlement", request(Map.of("payoutDeadlineBusinessDays", 61))),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("Missing body or empty values answer SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsEmptyPayload() {
    assertErrorCode(
        () -> service.updateGroup(ADMIN_ID, "settlement", null),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    assertErrorCode(
        () -> service.updateGroup(ADMIN_ID, "settlement", request(Map.of())),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("History is newest first and paginates with the right total")
  void historyIsNewestFirstAndPaginated() {
    Instant base = Instant.parse("2026-11-20T10:00:00Z");
    changes.add(changeRecord(base, "payoutDeadlineBusinessDays", null, 15));
    changes.add(changeRecord(base.plusSeconds(60), "payoutDeadlineBusinessDays", 15, 20));
    changes.add(changeRecord(base.plusSeconds(120), "settlementReminderBusinessDays", 3, 4));

    PageResponse<SystemParameterChangeResponse> firstPage =
        service.listHistory(ADMIN_ID, "settlement", new PageRequest(0, 2));

    ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
    verify(changeRepository).findByParameterGroup(eq("settlement"), pageableCaptor.capture());
    Sort sort = pageableCaptor.getValue().getSort();
    assertThat(sort.getOrderFor("occurredAt")).isEqualTo(Sort.Order.desc("occurredAt"));
    assertThat(sort.getOrderFor("id")).isEqualTo(Sort.Order.asc("id"));

    assertThat(firstPage.getTotalElements()).isEqualTo(3);
    assertThat(firstPage.getTotalPages()).isEqualTo(2);
    assertThat(firstPage.getContent()).hasSize(2);
    assertThat(firstPage.getContent().getFirst().key()).isEqualTo("settlementReminderBusinessDays");

    PageResponse<SystemParameterChangeResponse> secondPage =
        service.listHistory(ADMIN_ID, "settlement", new PageRequest(1, 2));
    assertThat(secondPage.getContent()).hasSize(1);
    assertThat(secondPage.getContent().getFirst().previousValue()).isNull();
  }

  private List<SystemParameter> rowsOf(String group) {
    return rows.values().stream().filter(row -> group.equals(row.getParameterGroup())).toList();
  }

  private PageImpl<SystemParameterChange> historyPage(String group, Pageable pageable) {
    List<SystemParameterChange> sorted =
        changes.stream()
            .filter(change -> group.equals(change.getParameterGroup()))
            .sorted(
                Comparator.comparing(SystemParameterChange::getOccurredAt)
                    .reversed()
                    .thenComparing(SystemParameterChange::getId))
            .toList();
    int from = (int) Math.min(pageable.getOffset(), sorted.size());
    int to = Math.min(from + pageable.getPageSize(), sorted.size());
    return new PageImpl<>(sorted.subList(from, to), pageable, sorted.size());
  }

  private SystemParameterChange changeRecord(
      Instant occurredAt, String key, Integer previousValue, Integer newValue) {
    return SystemParameterChange.builder()
        .id(UUID.randomUUID())
        .parameterGroup("settlement")
        .parameterKey(key)
        .previousValue(previousValue)
        .newValue(newValue)
        .actorAccountId(ADMIN_ID)
        .occurredAt(occurredAt)
        .build();
  }

  private UpdateSystemParameterValuesRequest request(Map<String, Integer> values) {
    return new UpdateSystemParameterValuesRequest(values);
  }

  private void assertErrorCode(Runnable call, ErrorCode expected) {
    assertThatThrownBy(call::run)
        .isInstanceOf(BusinessException.class)
        .extracting(error -> ((BusinessException) error).getErrorCode())
        .isEqualTo(expected);
  }
}
