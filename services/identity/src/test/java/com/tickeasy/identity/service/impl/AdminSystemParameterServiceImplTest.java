package com.tickeasy.identity.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.entry;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.request.UpdateSystemParameterValuesRequest;
import com.tickeasy.identity.model.dto.response.SystemParameterChangeResponse;
import com.tickeasy.identity.model.dto.response.SystemParameterGroupResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.SystemParameter;
import com.tickeasy.identity.model.entity.SystemParameterChange;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.SystemParameterChangeRepository;
import com.tickeasy.identity.repository.SystemParameterRepository;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.SystemParameterValuesReader;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class AdminSystemParameterServiceImplTest {

  private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OUTSIDER_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");

  private final Map<String, SystemParameter> rows = new LinkedHashMap<>();
  private final Map<UUID, Account> accounts = new LinkedHashMap<>();
  private final List<SystemParameterChange> changes = new ArrayList<>();

  private PlatformStaffService platformStaffService;
  private SystemParameterRepository systemParameterRepository;
  private SystemParameterChangeRepository changeRepository;
  private AccountRepository accountRepository;
  private SystemParameterValuesReader valuesReader;
  private AdminSystemParameterServiceImpl service;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    rows.clear();
    accounts.clear();
    changes.clear();

    platformStaffService = mock(PlatformStaffService.class);
    systemParameterRepository = mock(SystemParameterRepository.class);
    changeRepository = mock(SystemParameterChangeRepository.class);
    accountRepository = mock(AccountRepository.class);

    Account staff =
        Account.builder().email("staff@example.com").displayName("Nguyen Van Staff").build();
    staff.setId(STAFF_ID);
    accounts.put(STAFF_ID, staff);
    when(platformStaffService.requireActiveStaff(STAFF_ID)).thenReturn(staff);
    when(platformStaffService.requireActiveStaff(OUTSIDER_ID))
        .thenThrow(new BusinessException(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED));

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

    when(accountRepository.findById(any()))
        .thenAnswer(invocation -> Optional.ofNullable(accounts.get(invocation.getArgument(0))));
    when(accountRepository.findAllById(any()))
        .thenAnswer(
            invocation -> {
              List<Account> found = new ArrayList<>();
              for (UUID id : (Iterable<UUID>) invocation.getArgument(0)) {
                if (accounts.containsKey(id)) {
                  found.add(accounts.get(id));
                }
              }
              return found;
            });

    valuesReader = new SystemParameterValuesReader(systemParameterRepository);

    service =
        new AdminSystemParameterServiceImpl(
            platformStaffService,
            systemParameterRepository,
            changeRepository,
            accountRepository,
            valuesReader);
  }

  @Test
  @DisplayName("Empty database returns the documented defaults without updatedBy")
  void returnsDefaultsWhenNothingStored() {
    SystemParameterGroupResponse response = service.getGroup(STAFF_ID, "review");

    assertThat(response.group()).isEqualTo("review");
    assertThat(response.values())
        .containsExactly(
            entry("organizerApplicationSlaBusinessDays", 2),
            entry("supplementDeadlineDays", 14),
            entry("supplementReminderDays", 3),
            entry("invitationExpiryDays", 7));
    assertThat(response.updatedAt()).isNull();
    assertThat(response.updatedBy()).isNull();
  }

  @Test
  @DisplayName("Unknown group answers 404 instead of falling back to defaults")
  void rejectsUnknownGroup() {
    assertThatThrownBy(() -> service.getGroup(STAFF_ID, "unknown"))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  @DisplayName("Partial update only changes the submitted key and records one history row")
  void partialUpdateChangesOnlySubmittedKey() {
    SystemParameterGroupResponse response =
        service.updateGroup(STAFF_ID, "review", request(Map.of("supplementDeadlineDays", 20)));

    assertThat(response.values())
        .containsEntry("supplementDeadlineDays", 20)
        .containsEntry("organizerApplicationSlaBusinessDays", 2)
        .containsEntry("supplementReminderDays", 3)
        .containsEntry("invitationExpiryDays", 7);
    assertThat(response.updatedAt()).isEqualTo(changes.getFirst().getOccurredAt());
    assertThat(response.updatedBy().accountId()).isEqualTo(STAFF_ID);
    assertThat(response.updatedBy().name()).isEqualTo("Nguyen Van Staff");

    assertThat(changes).hasSize(1);
    SystemParameterChange change = changes.getFirst();
    assertThat(change.getParameterGroup()).isEqualTo("review");
    assertThat(change.getParameterKey()).isEqualTo("supplementDeadlineDays");
    assertThat(change.getPreviousValue()).isNull();
    assertThat(change.getNewValue()).isEqualTo(20);
    assertThat(change.getActorAccountId()).isEqualTo(STAFF_ID);
  }

  @Test
  @DisplayName("Multiple keys in one save share a single occurredAt")
  void multipleKeysShareOneTimestamp() {
    SystemParameterGroupResponse response =
        service.updateGroup(
            STAFF_ID,
            "review",
            request(Map.of("supplementDeadlineDays", 20, "supplementReminderDays", 5)));

    assertThat(changes).hasSize(2);
    Instant occurredAt = changes.getFirst().getOccurredAt();
    assertThat(changes).allMatch(change -> occurredAt.equals(change.getOccurredAt()));
    assertThat(response.updatedAt()).isEqualTo(occurredAt);
    assertThat(rows.values()).allMatch(row -> occurredAt.equals(row.getUpdatedAt()));
  }

  @Test
  @DisplayName("A second save of the same key chains previousValue to the stored value")
  void consecutiveSavesAreChainedInHistory() {
    service.updateGroup(STAFF_ID, "review", request(Map.of("supplementDeadlineDays", 20)));
    service.updateGroup(STAFF_ID, "review", request(Map.of("supplementDeadlineDays", 21)));

    assertThat(changes).hasSize(2);
    assertThat(changes.get(0).getPreviousValue()).isNull();
    assertThat(changes.get(0).getNewValue()).isEqualTo(20);
    assertThat(changes.get(1).getPreviousValue()).isEqualTo(20);
    assertThat(changes.get(1).getNewValue()).isEqualTo(21);
    assertThat(service.getGroup(STAFF_ID, "review").values())
        .containsEntry("supplementDeadlineDays", 21);
  }

  @Test
  @DisplayName("Unknown key answers SYSTEM_PARAMETER_KEY_INVALID")
  void rejectsUnknownKey() {
    assertErrorCode(
        () -> service.updateGroup(STAFF_ID, "review", request(Map.of("unknownKey", 1))),
        ErrorCode.SYSTEM_PARAMETER_KEY_INVALID);
    assertThat(changes).isEmpty();
  }

  @Test
  @DisplayName("Out of range value answers SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsOutOfRangeValue() {
    assertErrorCode(
        () -> service.updateGroup(STAFF_ID, "review", request(Map.of("invitationExpiryDays", 31))),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("Missing body or empty values answer SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsEmptyPayload() {
    assertErrorCode(
        () -> service.updateGroup(STAFF_ID, "review", null),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    assertErrorCode(
        () -> service.updateGroup(STAFF_ID, "review", request(Map.of())),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("Reminder must stay strictly before the supplement deadline")
  void rejectsInconsistentCombination() {
    assertErrorCode(
        () ->
            service.updateGroup(
                STAFF_ID,
                "review",
                request(Map.of("supplementDeadlineDays", 5, "supplementReminderDays", 5))),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);

    SystemParameterGroupResponse valid =
        service.updateGroup(
            STAFF_ID,
            "review",
            request(Map.of("supplementDeadlineDays", 5, "supplementReminderDays", 4)));
    assertThat(valid.values()).containsEntry("supplementReminderDays", 4);
  }

  @Test
  @DisplayName("Saving a group refreshes the values business services read next")
  void updateGroupRefreshesCachedValues() {
    assertThat(
            valuesReader.readInt(
                SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
        .isEqualTo(2);

    service.updateGroup(
        STAFF_ID, "review", request(Map.of("organizerApplicationSlaBusinessDays", 3)));

    assertThat(
            valuesReader.readInt(
                SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
        .isEqualTo(3);
  }

  @Test
  @DisplayName("Saving a group keeps the cached values until the transaction commits")
  void updateGroupRefreshesCacheOnlyAfterCommit() {
    TransactionSynchronizationManager.initSynchronization();
    try {
      assertThat(
              valuesReader.readInt(
                  SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
          .isEqualTo(2);

      service.updateGroup(
          STAFF_ID, "review", request(Map.of("organizerApplicationSlaBusinessDays", 3)));

      assertThat(
              valuesReader.readInt(
                  SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
          .isEqualTo(2);

      TransactionSynchronizationManager.getSynchronizations()
          .forEach(TransactionSynchronization::afterCommit);

      assertThat(
              valuesReader.readInt(
                  SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
          .isEqualTo(3);
    } finally {
      TransactionSynchronizationManager.clearSynchronization();
    }
  }

  @Test
  @DisplayName("History is newest first and paginates with the right total")
  void historyIsNewestFirstAndPaginated() {
    Instant base = Instant.parse("2026-11-20T10:00:00Z");
    changes.add(changeRecord(base, "supplementDeadlineDays", 14, 15));
    changes.add(changeRecord(base.plusSeconds(60), "supplementDeadlineDays", 15, 16));
    changes.add(changeRecord(base.plusSeconds(120), "supplementReminderDays", 3, 4));

    PageResponse<SystemParameterChangeResponse> firstPage =
        service.listHistory(STAFF_ID, "review", new PageRequest(0, 2));

    ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
    verify(changeRepository).findByParameterGroup(eq("review"), pageableCaptor.capture());
    Sort sort = pageableCaptor.getValue().getSort();
    assertThat(sort.getOrderFor("occurredAt")).isEqualTo(Sort.Order.desc("occurredAt"));
    assertThat(sort.getOrderFor("id")).isEqualTo(Sort.Order.asc("id"));

    assertThat(firstPage.getTotalElements()).isEqualTo(3);
    assertThat(firstPage.getTotalPages()).isEqualTo(2);
    assertThat(firstPage.getContent()).hasSize(2);
    assertThat(firstPage.getContent().getFirst().key()).isEqualTo("supplementReminderDays");
    assertThat(firstPage.getContent().getLast().key()).isEqualTo("supplementDeadlineDays");

    PageResponse<SystemParameterChangeResponse> secondPage =
        service.listHistory(STAFF_ID, "review", new PageRequest(1, 2));
    assertThat(secondPage.getContent()).hasSize(1);
    assertThat(secondPage.getContent().getFirst().previousValue()).isEqualTo(14);
  }

  @Test
  @DisplayName("A token without the platform staff role answers 403 before reading parameters")
  void rejectsNonStaff() {
    assertThatThrownBy(() -> service.getGroup(OUTSIDER_ID, "review"))
        .isInstanceOf(BusinessException.class)
        .extracting(error -> ((BusinessException) error).getErrorCode().getStatus())
        .isEqualTo(403);
    verifyNoInteractions(systemParameterRepository, changeRepository);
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
        .parameterGroup("review")
        .parameterKey(key)
        .previousValue(previousValue)
        .newValue(newValue)
        .actorAccountId(STAFF_ID)
        .occurredAt(occurredAt)
        .build();
  }

  private UpdateSystemParameterValuesRequest request(Map<String, Integer> values) {
    return new UpdateSystemParameterValuesRequest(values);
  }

  private void assertErrorCode(ThrowingCall call, ErrorCode expected) {
    assertThatThrownBy(call::run)
        .isInstanceOf(BusinessException.class)
        .extracting(error -> ((BusinessException) error).getErrorCode())
        .isEqualTo(expected);
  }

  @FunctionalInterface
  private interface ThrowingCall {
    void run();
  }
}
