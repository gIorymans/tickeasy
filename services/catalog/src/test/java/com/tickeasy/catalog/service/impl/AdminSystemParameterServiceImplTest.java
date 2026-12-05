package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.entry;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import com.tickeasy.catalog.repository.PlatformConfigChangeRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;

class AdminSystemParameterServiceImplTest {

  private static final UUID ADMIN_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");

  private final Map<String, PlatformConfig> configs = new HashMap<>();
  private final List<PlatformConfigChange> changes = new ArrayList<>();

  private PlatformConfigRepository platformConfigRepository;
  private PlatformConfigChangeRepository changeRepository;
  private AdminSystemParameterServiceImpl service;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    configs.clear();
    changes.clear();

    platformConfigRepository = mock(PlatformConfigRepository.class);
    changeRepository = mock(PlatformConfigChangeRepository.class);

    when(platformConfigRepository.findByKey(anyString()))
        .thenAnswer(invocation -> Optional.ofNullable(configs.get(invocation.getArgument(0))));
    when(platformConfigRepository.save(any()))
        .thenAnswer(
            invocation -> {
              PlatformConfig config = invocation.getArgument(0);
              configs.put(config.getKey(), config);
              return config;
            });

    doAnswer(
            invocation -> {
              for (PlatformConfigChange change :
                  (Iterable<PlatformConfigChange>) invocation.getArgument(0)) {
                changes.add(change);
              }
              return List.of();
            })
        .when(changeRepository)
        .saveAll(any());

    when(changeRepository.findByGroup(anyString(), any()))
        .thenAnswer(
            invocation -> historyPage(invocation.getArgument(0), invocation.getArgument(1)));

    service = new AdminSystemParameterServiceImpl(platformConfigRepository, changeRepository);
  }

  @Test
  @DisplayName("Finance group falls back to 80 percent and no updatedBy")
  void financeDefaults() {
    SystemParameterGroupResponse response = service.getGroup("finance");

    assertThat(response.values()).containsExactly(entry("buyerCancellationMaxRefundRateBp", 8_000));
    assertThat(response.updatedAt()).isNull();
    assertThat(response.updatedBy()).isNull();
  }

  @Test
  @DisplayName(
      "Operations group exposes the legacy endpoint keys, the review SLA and the account limit")
  void operationsDefaults() {
    SystemParameterGroupResponse response = service.getGroup("operations");

    assertThat(response.values())
        .containsExactly(
            entry("reservationTtlSeconds", 900),
            entry("maxTicketsPerOrderDefault", 10),
            entry("waitingRoomThreshold", 5_000),
            entry("checkinWindowBeforeMinutes", 120),
            entry("checkinWindowAfterMinutes", 60),
            entry("eventReviewSlaBusinessDays", 2),
            entry("maxTicketsPerAccountLimit", 1_000));
  }

  @Test
  @DisplayName("Unknown group answers 404")
  void rejectsUnknownGroup() {
    assertThatThrownBy(() -> service.getGroup("review"))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  @DisplayName("Finance update writes the field and one history row")
  void updatesFinanceGroup() {
    financeConfig();

    SystemParameterGroupResponse response =
        service.updateGroup(
            ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 9_000)));

    assertThat(response.values()).containsEntry("buyerCancellationMaxRefundRateBp", 9_000);
    assertThat(response.updatedBy().accountId()).isEqualTo(ADMIN_ID);
    PlatformConfig stored = configs.get("FINANCE_DEFAULTS");
    assertThat(stored.getBuyerCancellationMaxRefundRateBp()).isEqualTo(9_000);
    assertThat(stored.getDefaultFeeRateBp()).isEqualTo(500);
    assertThat(stored.getUpdatedByUserId()).isEqualTo(ADMIN_ID);

    assertThat(changes).hasSize(1);
    PlatformConfigChange change = changes.getFirst();
    assertThat(change.getGroup()).isEqualTo("finance");
    assertThat(change.getKey()).isEqualTo("buyerCancellationMaxRefundRateBp");
    assertThat(change.getPreviousValue()).isEqualTo(8_000);
    assertThat(change.getNewValue()).isEqualTo(9_000);
    assertThat(change.getActorAccountId()).isEqualTo(ADMIN_ID);
    assertThat(change.getActorName()).isNull();
    assertThat(change.getOccurredAt()).isEqualTo(response.updatedAt());
  }

  @Test
  @DisplayName("Finance update requires an existing FINANCE_DEFAULTS document")
  void financeUpdateRequiresExistingConfig() {
    assertErrorCode(
        () ->
            service.updateGroup(
                ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 9_000))),
        ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    assertThat(configs).isEmpty();
    assertThat(changes).isEmpty();
    verify(platformConfigRepository, never()).save(any());
  }

  @Test
  @DisplayName("Finance update joins the catalog transaction")
  void financeUpdateRunsInCatalogTransaction() throws NoSuchMethodException {
    Transactional transactional =
        AdminSystemParameterServiceImpl.class
            .getMethod(
                "updateGroup", UUID.class, String.class, UpdateSystemParameterValuesRequest.class)
            .getAnnotation(Transactional.class);

    assertThat(transactional).isNotNull();
    assertThat(transactional.value()).isEqualTo("catalogTransactionManager");
  }

  @Test
  @DisplayName("Operations update only touches the submitted key")
  void partialOperationsUpdate() {
    service.updateGroup(ADMIN_ID, "operations", request(Map.of("waitingRoomThreshold", 8_000)));

    PlatformConfig stored = configs.get("SYSTEM_PARAMETERS");
    assertThat(stored.getWaitingRoomThreshold()).isEqualTo(8_000);
    assertThat(stored.getReservationTtlSeconds()).isNull();
    assertThat(service.getGroup("operations").values())
        .containsEntry("waitingRoomThreshold", 8_000)
        .containsEntry("reservationTtlSeconds", 900);
  }

  @Test
  @DisplayName("Saving the stored value again writes no history")
  void unchangedValueWritesNoHistory() {
    financeConfig();

    service.updateGroup(
        ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 9_000)));
    service.updateGroup(
        ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 9_000)));

    assertThat(changes).hasSize(1);
  }

  @Test
  @DisplayName("Changing the refund ceiling rotates the refund policy config version")
  void changingRefundCeilingRotatesConfigVersion() {
    financeConfig();

    SystemParameterGroupResponse response =
        service.updateGroup(
            ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 5_000)));

    assertThat(response.values()).containsEntry("buyerCancellationMaxRefundRateBp", 5_000);
    PlatformConfig stored = configs.get("FINANCE_DEFAULTS");
    assertThat(stored.getRefundPolicyConfigVersion()).isNotEqualTo("rp-v1");
    assertThat(stored.getRefundPolicyConfigVersion()).isEqualTo(response.updatedAt().toString());
    assertThat(changes).hasSize(1);
  }

  @Test
  @DisplayName("Submitting the current refund ceiling keeps the config version")
  void unchangedRefundCeilingKeepsConfigVersion() {
    financeConfig();

    service.updateGroup(
        ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 8_000)));

    assertThat(configs.get("FINANCE_DEFAULTS").getRefundPolicyConfigVersion()).isEqualTo("rp-v1");
    assertThat(changes).isEmpty();
  }

  @Test
  @DisplayName("Operations updates never rotate the refund policy config version")
  void operationsUpdateKeepsRefundConfigVersion() {
    financeConfig();

    service.updateGroup(ADMIN_ID, "operations", request(Map.of("reservationTtlSeconds", 1_200)));

    assertThat(configs.get("FINANCE_DEFAULTS").getRefundPolicyConfigVersion()).isEqualTo("rp-v1");
    assertThat(configs.get("SYSTEM_PARAMETERS").getReservationTtlSeconds()).isEqualTo(1_200);
  }

  @Test
  @DisplayName("Unknown key answers SYSTEM_PARAMETER_KEY_INVALID and saves nothing")
  void rejectsUnknownKey() {
    assertErrorCode(
        () ->
            service.updateGroup(ADMIN_ID, "finance", request(Map.of("buyerCancellationRate", 10))),
        ErrorCode.SYSTEM_PARAMETER_KEY_INVALID);
    verify(platformConfigRepository, never()).save(any());
  }

  @Test
  @DisplayName("Out of range value answers SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsOutOfRangeValue() {
    assertErrorCode(
        () ->
            service.updateGroup(
                ADMIN_ID, "finance", request(Map.of("buyerCancellationMaxRefundRateBp", 10_001))),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    assertErrorCode(
        () ->
            service.updateGroup(
                ADMIN_ID, "operations", request(Map.of("reservationTtlSeconds", 30))),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("Missing body or empty values answer SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE")
  void rejectsEmptyPayload() {
    assertErrorCode(
        () -> service.updateGroup(ADMIN_ID, "finance", null),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    assertErrorCode(
        () -> service.updateGroup(ADMIN_ID, "finance", request(Map.of())),
        ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
  }

  @Test
  @DisplayName("History is newest first and paginates with the right total")
  void historyIsNewestFirstAndPaginated() {
    Instant base = Instant.parse("2026-11-20T10:00:00Z");
    changes.add(changeRecord(base, "buyerCancellationMaxRefundRateBp", null, 8_000));
    changes.add(
        changeRecord(base.plusSeconds(60), "buyerCancellationMaxRefundRateBp", 8_000, 9_000));
    changes.add(
        changeRecord(base.plusSeconds(120), "buyerCancellationMaxRefundRateBp", 9_000, 9_500));

    PageResponse<SystemParameterChangeResponse> firstPage =
        service.listHistory("finance", new PageRequest(0, 2));

    ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
    verify(changeRepository).findByGroup(eq("finance"), pageableCaptor.capture());
    Sort sort = pageableCaptor.getValue().getSort();
    assertThat(sort.getOrderFor("occurredAt")).isEqualTo(Sort.Order.desc("occurredAt"));
    assertThat(sort.getOrderFor("id")).isEqualTo(Sort.Order.asc("id"));

    assertThat(firstPage.getTotalElements()).isEqualTo(3);
    assertThat(firstPage.getTotalPages()).isEqualTo(2);
    assertThat(firstPage.getContent()).hasSize(2);
    assertThat(firstPage.getContent().getFirst().newValue()).isEqualTo(9_500);

    PageResponse<SystemParameterChangeResponse> secondPage =
        service.listHistory("finance", new PageRequest(1, 2));
    assertThat(secondPage.getContent()).hasSize(1);
    assertThat(secondPage.getContent().getFirst().previousValue()).isNull();
  }

  private PlatformConfig financeConfig() {
    PlatformConfig config =
        PlatformConfig.builder()
            .id(new ObjectId())
            .key("FINANCE_DEFAULTS")
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(200)
            .buyerCancellationMaxRefundRateBp(8_000)
            .refundPolicyConfigVersion("rp-v1")
            .financeConfigVersion("fin-v1")
            .updatedAt(Instant.now())
            .build();
    configs.put("FINANCE_DEFAULTS", config);
    return config;
  }

  private PageImpl<PlatformConfigChange> historyPage(String group, Pageable pageable) {
    List<PlatformConfigChange> sorted =
        changes.stream()
            .filter(change -> group.equals(change.getGroup()))
            .sorted(
                Comparator.comparing(PlatformConfigChange::getOccurredAt)
                    .reversed()
                    .thenComparing(PlatformConfigChange::getId))
            .toList();
    int from = (int) Math.min(pageable.getOffset(), sorted.size());
    int to = Math.min(from + pageable.getPageSize(), sorted.size());
    return new PageImpl<>(sorted.subList(from, to), pageable, sorted.size());
  }

  private PlatformConfigChange changeRecord(
      Instant occurredAt, String key, Integer previousValue, Integer newValue) {
    return PlatformConfigChange.builder()
        .id(new ObjectId())
        .group("finance")
        .key(key)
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
