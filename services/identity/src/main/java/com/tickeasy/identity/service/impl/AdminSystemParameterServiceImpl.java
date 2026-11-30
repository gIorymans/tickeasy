package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.jpa.PageMapper;
import com.tickeasy.identity.model.dto.request.UpdateSystemParameterValuesRequest;
import com.tickeasy.identity.model.dto.response.SystemParameterActorResponse;
import com.tickeasy.identity.model.dto.response.SystemParameterChangeResponse;
import com.tickeasy.identity.model.dto.response.SystemParameterGroupResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.SystemParameter;
import com.tickeasy.identity.model.entity.SystemParameterChange;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.SystemParameterChangeRepository;
import com.tickeasy.identity.repository.SystemParameterRepository;
import com.tickeasy.identity.service.AdminSystemParameterService;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.SystemParameterValuesReader;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class AdminSystemParameterServiceImpl implements AdminSystemParameterService {

  private final PlatformStaffService platformStaffService;
  private final SystemParameterRepository systemParameterRepository;
  private final SystemParameterChangeRepository systemParameterChangeRepository;
  private final AccountRepository accountRepository;
  private final SystemParameterValuesReader valuesReader;

  @Override
  @Transactional(readOnly = true)
  public SystemParameterGroupResponse getGroup(UUID staffAccountId, String groupCode) {
    platformStaffService.requireActiveStaff(staffAccountId);
    SystemParameterGroup group = requireGroup(groupCode);
    return toGroupResponse(group, loadRows(group));
  }

  @Override
  @Transactional
  public SystemParameterGroupResponse updateGroup(
      UUID staffAccountId, String groupCode, UpdateSystemParameterValuesRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    SystemParameterGroup group = requireGroup(groupCode);
    Map<String, Integer> submitted = validateSubmittedValues(group, request);
    Map<String, SystemParameter> rows = loadRows(group);
    Map<String, Integer> merged = merge(group, rows, submitted);
    group.validateCombination(merged);

    Instant occurredAt = Instant.now();
    List<SystemParameter> changedRows = new ArrayList<>();
    List<SystemParameterChange> changes = new ArrayList<>();
    for (Map.Entry<String, Integer> entry : submitted.entrySet()) {
      SystemParameter current = rows.get(entry.getKey());
      Integer previousValue = current != null ? current.getValue() : null;
      if (previousValue != null && previousValue.equals(entry.getValue())) {
        continue;
      }
      SystemParameter row =
          current != null
              ? current
              : SystemParameter.builder()
                  .id(UUID.randomUUID())
                  .parameterGroup(group.getCode())
                  .parameterKey(entry.getKey())
                  .build();
      row.setValue(entry.getValue());
      row.setUpdatedBy(staffAccountId);
      row.setUpdatedAt(occurredAt);
      changedRows.add(row);
      changes.add(
          SystemParameterChange.builder()
              .id(UUID.randomUUID())
              .parameterGroup(group.getCode())
              .parameterKey(entry.getKey())
              .previousValue(previousValue)
              .newValue(entry.getValue())
              .actorAccountId(staffAccountId)
              .occurredAt(occurredAt)
              .build());
    }

    if (!changedRows.isEmpty()) {
      systemParameterRepository.saveAll(changedRows);
      systemParameterChangeRepository.saveAll(changes);
      invalidateAfterCommit(group);
      return new SystemParameterGroupResponse(
          group.getCode(),
          orderValues(group, merged),
          occurredAt,
          new SystemParameterActorResponse(staffAccountId, accountName(staffAccountId)));
    }
    SystemParameter latest = latest(rows.values());
    return new SystemParameterGroupResponse(
        group.getCode(),
        orderValues(group, merged),
        latest != null ? latest.getUpdatedAt() : null,
        actorOf(latest != null ? latest.getUpdatedBy() : null));
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<SystemParameterChangeResponse> listHistory(
      UUID staffAccountId, String groupCode, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);
    SystemParameterGroup group = requireGroup(groupCode);
    int page = pageRequest != null ? pageRequest.getPage() : 0;
    int size = pageRequest != null ? pageRequest.getSize() : PageRequest.DEFAULT_SIZE;
    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            page, size, Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by("id")));
    Page<SystemParameterChange> history =
        systemParameterChangeRepository.findByParameterGroup(group.getCode(), pageable);
    Map<UUID, String> names = accountNames(history.getContent());
    List<SystemParameterChangeResponse> content =
        history.getContent().stream().map(change -> toChangeResponse(change, names)).toList();
    return PageMapper.toPageResponse(history, content);
  }

  private SystemParameterGroup requireGroup(String groupCode) {
    Optional<SystemParameterGroup> group = SystemParameterGroup.fromCode(groupCode);
    if (group.isEmpty()) {
      throw new ResourceNotFoundException("System parameter group does not exist: " + groupCode);
    }
    return group.get();
  }

  private Map<String, Integer> validateSubmittedValues(
      SystemParameterGroup group, UpdateSystemParameterValuesRequest request) {
    if (request == null || request.getValues() == null || request.getValues().isEmpty()) {
      throw new BusinessException(ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    }
    Map<String, Integer> submitted = new LinkedHashMap<>();
    for (Map.Entry<String, Integer> entry : request.getValues().entrySet()) {
      SystemParameterGroup.Definition definition = group.definition(entry.getKey());
      if (definition == null) {
        throw new BusinessException(ErrorCode.SYSTEM_PARAMETER_KEY_INVALID);
      }
      if (!definition.allows(entry.getValue())) {
        throw new BusinessException(ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
      }
      submitted.put(entry.getKey(), entry.getValue());
    }
    return submitted;
  }

  private Map<String, SystemParameter> loadRows(SystemParameterGroup group) {
    Map<String, SystemParameter> rows = new LinkedHashMap<>();
    systemParameterRepository
        .findByParameterGroup(group.getCode())
        .forEach(row -> rows.put(row.getParameterKey(), row));
    return rows;
  }

  private Map<String, Integer> merge(
      SystemParameterGroup group,
      Map<String, SystemParameter> rows,
      Map<String, Integer> submitted) {
    Map<String, Integer> merged =
        new LinkedHashMap<>(SystemParameterValuesReader.merge(group, rows));
    submitted.forEach(merged::put);
    return merged;
  }

  private Map<String, Integer> orderValues(
      SystemParameterGroup group, Map<String, Integer> merged) {
    Map<String, Integer> ordered = new LinkedHashMap<>();
    group
        .getDefinitions()
        .forEach(definition -> ordered.put(definition.key(), merged.get(definition.key())));
    return ordered;
  }

  private SystemParameterGroupResponse toGroupResponse(
      SystemParameterGroup group, Map<String, SystemParameter> rows) {
    Map<String, Integer> values = SystemParameterValuesReader.merge(group, rows);
    SystemParameter latest = latest(rows.values());
    return new SystemParameterGroupResponse(
        group.getCode(),
        values,
        latest != null ? latest.getUpdatedAt() : null,
        actorOf(latest != null ? latest.getUpdatedBy() : null));
  }

  private void invalidateAfterCommit(SystemParameterGroup group) {
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              valuesReader.invalidate(group);
            }
          });
      return;
    }
    valuesReader.invalidate(group);
  }

  private SystemParameter latest(Iterable<SystemParameter> rows) {
    SystemParameter latest = null;
    for (SystemParameter row : rows) {
      if (latest == null
          || (row.getUpdatedAt() != null
              && (latest.getUpdatedAt() == null
                  || row.getUpdatedAt().isAfter(latest.getUpdatedAt())))) {
        latest = row;
      }
    }
    return latest;
  }

  private SystemParameterActorResponse actorOf(UUID accountId) {
    if (accountId == null) {
      return null;
    }
    return new SystemParameterActorResponse(accountId, accountName(accountId));
  }

  private String accountName(UUID accountId) {
    return accountRepository.findById(accountId).map(this::displayNameOf).orElse(null);
  }

  private Map<UUID, String> accountNames(List<SystemParameterChange> changes) {
    Set<UUID> accountIds = new HashSet<>();
    changes.forEach(
        change -> {
          if (change.getActorAccountId() != null) {
            accountIds.add(change.getActorAccountId());
          }
        });
    Map<UUID, String> names = new LinkedHashMap<>();
    accountRepository
        .findAllById(accountIds)
        .forEach(account -> names.put(account.getId(), displayNameOf(account)));
    return names;
  }

  private SystemParameterChangeResponse toChangeResponse(
      SystemParameterChange change, Map<UUID, String> names) {
    SystemParameterActorResponse actor =
        change.getActorAccountId() != null
            ? new SystemParameterActorResponse(
                change.getActorAccountId(), names.get(change.getActorAccountId()))
            : null;
    return new SystemParameterChangeResponse(
        change.getId(),
        change.getParameterGroup(),
        change.getParameterKey(),
        change.getPreviousValue(),
        change.getNewValue(),
        change.getOccurredAt(),
        actor);
  }

  private String displayNameOf(Account account) {
    if (StringUtils.hasText(account.getDisplayName())) {
      return account.getDisplayName();
    }
    if (StringUtils.hasText(account.getFullName())) {
      return account.getFullName();
    }
    return account.getEmail();
  }
}
