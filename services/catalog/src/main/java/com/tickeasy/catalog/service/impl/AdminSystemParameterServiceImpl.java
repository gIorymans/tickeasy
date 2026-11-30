package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterActorResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import com.tickeasy.catalog.model.enums.PlatformSystemParameterGroup;
import com.tickeasy.catalog.repository.PlatformConfigChangeRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminSystemParameterServiceImpl implements AdminSystemParameterService {

  private final PlatformConfigRepository platformConfigRepository;
  private final PlatformConfigChangeRepository platformConfigChangeRepository;

  @Override
  public SystemParameterGroupResponse getGroup(String groupCode) {
    PlatformSystemParameterGroup group = requireGroup(groupCode);
    PlatformConfig config = platformConfigRepository.findByKey(group.getConfigKey()).orElse(null);
    return toGroupResponse(group, config);
  }

  @Override
  @Transactional("catalogTransactionManager")
  public SystemParameterGroupResponse updateGroup(
      UUID adminId, String groupCode, UpdateSystemParameterValuesRequest request) {
    PlatformSystemParameterGroup group = requireGroup(groupCode);
    Map<String, Integer> submitted = validateSubmittedValues(group, request);
    PlatformConfig config = platformConfigRepository.findByKey(group.getConfigKey()).orElse(null);
    if (config == null) {
      if (group.requiresExistingConfig()) {
        throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
      }
      config = PlatformConfig.builder().id(new ObjectId()).key(group.getConfigKey()).build();
    }

    Map<String, Integer> changedValues = new LinkedHashMap<>();
    List<PlatformConfigChange> changes = new ArrayList<>();
    Instant occurredAt = Instant.now();
    for (Map.Entry<String, Integer> entry : submitted.entrySet()) {
      PlatformSystemParameterGroup.Definition definition = group.definition(entry.getKey());
      Integer previousValue = definition.readFrom(config);
      if (previousValue != null && previousValue.equals(entry.getValue())) {
        continue;
      }
      definition.writeTo(config, entry.getValue());
      changedValues.put(entry.getKey(), entry.getValue());
      changes.add(
          PlatformConfigChange.builder()
              .id(new ObjectId())
              .group(group.getCode())
              .key(entry.getKey())
              .previousValue(previousValue)
              .newValue(entry.getValue())
              .actorAccountId(adminId)
              .actorName(null)
              .occurredAt(occurredAt)
              .build());
    }

    if (!changedValues.isEmpty()) {
      group.applyDerivedChanges(config, changedValues, occurredAt);
      config.setUpdatedByUserId(adminId);
      config.setUpdatedAt(occurredAt);
      platformConfigRepository.save(config);
      platformConfigChangeRepository.saveAll(changes);
      return new SystemParameterGroupResponse(
          group.getCode(),
          valuesOf(group, config),
          occurredAt,
          new SystemParameterActorResponse(adminId, null));
    }
    return toGroupResponse(group, config);
  }

  @Override
  public PageResponse<SystemParameterChangeResponse> listHistory(
      String groupCode, PageRequest pageRequest) {
    PlatformSystemParameterGroup group = requireGroup(groupCode);
    int page = pageRequest != null ? pageRequest.getPage() : 0;
    int size = pageRequest != null ? pageRequest.getSize() : PageRequest.DEFAULT_SIZE;
    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            page, size, Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by("id")));
    Page<PlatformConfigChange> history =
        platformConfigChangeRepository.findByGroup(group.getCode(), pageable);
    List<SystemParameterChangeResponse> content =
        history.getContent().stream().map(this::toChangeResponse).toList();
    return PageResponse.of(content, page, size, history.getTotalElements());
  }

  private PlatformSystemParameterGroup requireGroup(String groupCode) {
    Optional<PlatformSystemParameterGroup> group = PlatformSystemParameterGroup.fromCode(groupCode);
    if (group.isEmpty()) {
      throw new ResourceNotFoundException("System parameter group does not exist: " + groupCode);
    }
    return group.get();
  }

  private Map<String, Integer> validateSubmittedValues(
      PlatformSystemParameterGroup group, UpdateSystemParameterValuesRequest request) {
    if (request == null || request.getValues() == null || request.getValues().isEmpty()) {
      throw new BusinessException(ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
    }
    Map<String, Integer> submitted = new LinkedHashMap<>();
    for (Map.Entry<String, Integer> entry : request.getValues().entrySet()) {
      PlatformSystemParameterGroup.Definition definition = group.definition(entry.getKey());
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

  private Map<String, Integer> valuesOf(PlatformSystemParameterGroup group, PlatformConfig config) {
    Map<String, Integer> values = new LinkedHashMap<>();
    for (PlatformSystemParameterGroup.Definition definition : group.getDefinitions()) {
      Integer stored = definition.readFrom(config);
      values.put(definition.key(), stored != null ? stored : definition.defaultValue());
    }
    return values;
  }

  private SystemParameterGroupResponse toGroupResponse(
      PlatformSystemParameterGroup group, PlatformConfig config) {
    SystemParameterActorResponse updatedBy =
        config != null && config.getUpdatedByUserId() != null
            ? new SystemParameterActorResponse(config.getUpdatedByUserId(), null)
            : null;
    return new SystemParameterGroupResponse(
        group.getCode(),
        valuesOf(group, config),
        config != null ? config.getUpdatedAt() : null,
        updatedBy);
  }

  private SystemParameterChangeResponse toChangeResponse(PlatformConfigChange change) {
    SystemParameterActorResponse actor =
        change.getActorAccountId() != null
            ? new SystemParameterActorResponse(change.getActorAccountId(), change.getActorName())
            : null;
    return new SystemParameterChangeResponse(
        change.getId() != null ? change.getId().toHexString() : null,
        change.getGroup(),
        change.getKey(),
        change.getPreviousValue(),
        change.getNewValue(),
        change.getOccurredAt(),
        actor);
  }
}
