package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.model.dto.parameter.SystemParameterActorResponse;
import com.tickeasy.analytics.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.analytics.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.analytics.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.model.entity.SystemParameterChange;
import com.tickeasy.analytics.model.enums.SystemParameterGroup;
import com.tickeasy.analytics.repository.SystemParameterChangeRepository;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import com.tickeasy.analytics.service.AdminSystemParameterService;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.jpa.PageMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminSystemParameterServiceImpl implements AdminSystemParameterService {

  private final SystemParameterRepository systemParameterRepository;
  private final SystemParameterChangeRepository systemParameterChangeRepository;

  @Override
  @Transactional(readOnly = true)
  public SystemParameterGroupResponse getGroup(UUID actorAccountId, String groupCode) {
    SystemParameterGroup group = requireGroup(groupCode);
    return toGroupResponse(group, loadRows(group));
  }

  @Override
  @Transactional
  public SystemParameterGroupResponse updateGroup(
      UUID actorAccountId, String groupCode, UpdateSystemParameterValuesRequest request) {
    SystemParameterGroup group = requireGroup(groupCode);
    Map<String, Integer> submitted = validateSubmittedValues(group, request);
    Map<String, SystemParameter> rows = loadRows(group);
    Map<String, Integer> merged = merge(group, rows, submitted);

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
      row.setUpdatedBy(actorAccountId);
      row.setUpdatedAt(occurredAt);
      changedRows.add(row);
      changes.add(
          SystemParameterChange.builder()
              .id(UUID.randomUUID())
              .parameterGroup(group.getCode())
              .parameterKey(entry.getKey())
              .previousValue(previousValue)
              .newValue(entry.getValue())
              .actorAccountId(actorAccountId)
              .occurredAt(occurredAt)
              .build());
    }

    if (!changedRows.isEmpty()) {
      systemParameterRepository.saveAll(changedRows);
      systemParameterChangeRepository.saveAll(changes);
      return new SystemParameterGroupResponse(
          group.getCode(),
          orderValues(group, merged),
          occurredAt,
          new SystemParameterActorResponse(actorAccountId, null));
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
      UUID actorAccountId, String groupCode, PageRequest pageRequest) {
    SystemParameterGroup group = requireGroup(groupCode);
    int page = pageRequest != null ? pageRequest.getPage() : 0;
    int size = pageRequest != null ? pageRequest.getSize() : PageRequest.DEFAULT_SIZE;
    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            page, size, Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by("id")));
    Page<SystemParameterChange> history =
        systemParameterChangeRepository.findByParameterGroup(group.getCode(), pageable);
    List<SystemParameterChangeResponse> content =
        history.getContent().stream().map(this::toChangeResponse).toList();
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
    Map<String, Integer> merged = new LinkedHashMap<>();
    for (SystemParameterGroup.Definition definition : group.getDefinitions()) {
      SystemParameter row = rows.get(definition.key());
      merged.put(
          definition.key(),
          submitted.getOrDefault(
              definition.key(), row != null ? row.getValue() : definition.defaultValue()));
    }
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
    Map<String, Integer> values = new LinkedHashMap<>();
    group
        .getDefinitions()
        .forEach(
            definition -> {
              SystemParameter row = rows.get(definition.key());
              values.put(
                  definition.key(), row != null ? row.getValue() : definition.defaultValue());
            });
    SystemParameter latest = latest(rows.values());
    return new SystemParameterGroupResponse(
        group.getCode(),
        values,
        latest != null ? latest.getUpdatedAt() : null,
        actorOf(latest != null ? latest.getUpdatedBy() : null));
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
    return accountId != null ? new SystemParameterActorResponse(accountId, null) : null;
  }

  private SystemParameterChangeResponse toChangeResponse(SystemParameterChange change) {
    SystemParameterActorResponse actor =
        change.getActorAccountId() != null
            ? new SystemParameterActorResponse(change.getActorAccountId(), null)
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
}
