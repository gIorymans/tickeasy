package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.dto.request.AdminAuditLogQuery;
import com.tickeasy.identity.model.dto.response.AdminAuditLogResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.AdminAuditLog;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.AdminAuditLogRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.PlatformStaffService;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminAuditLogServiceImpl implements AdminAuditLogService {

  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogRepository auditLogRepository;
  private final AccountRepository accountRepository;

  @Override
  @Transactional
  public void record(
      UUID actorAccountId,
      AdminAuditAction action,
      AdminAuditTargetType targetType,
      String targetId,
      String note,
      Map<String, Object> metadata) {
    AdminAuditLog entry =
        AdminAuditLog.builder()
            .id(UUID.randomUUID())
            .actorAccountId(actorAccountId)
            .action(action)
            .targetType(targetType)
            .targetId(targetId)
            .note(note)
            .metadata(metadata)
            .occurredAt(Instant.now())
            .build();
    auditLogRepository.save(entry);
  }

  /** Newest first; the id breaks ties between entries written in the same instant. */
  @Override
  @Transactional(readOnly = true)
  public PageResponse<AdminAuditLogResponse> listAuditLogs(
      UUID staffAccountId, AdminAuditLogQuery query, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);
    if (query.from() != null && query.to() != null && query.from().isAfter(query.to())) {
      throw new BusinessException(ErrorCode.ADMIN_AUDIT_LOG_TIME_RANGE_INVALID);
    }

    Sort newestFirst = Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));
    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(), pageRequest.getSize(), newestFirst);
    Page<AdminAuditLog> page = auditLogRepository.findAll(matching(query), pageable);

    Map<UUID, String> actorNames = loadActorNames(page.getContent());
    List<AdminAuditLogResponse> content = new ArrayList<>();
    for (AdminAuditLog entry : page.getContent()) {
      content.add(toResponse(entry, actorNames));
    }
    return PageResponse.of(
        content, pageRequest.getPage(), pageRequest.getSize(), page.getTotalElements());
  }

  private Specification<AdminAuditLog> matching(AdminAuditLogQuery query) {
    return (root, criteriaQuery, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      if (query.targetType() != null) {
        predicates.add(builder.equal(root.get("targetType"), query.targetType()));
      }
      if (query.targetId() != null) {
        predicates.add(builder.equal(root.get("targetId"), query.targetId().trim()));
      }
      if (query.actorAccountId() != null) {
        predicates.add(builder.equal(root.get("actorAccountId"), query.actorAccountId()));
      }
      if (query.action() != null) {
        predicates.add(builder.equal(root.get("action"), query.action()));
      }
      if (query.from() != null) {
        predicates.add(builder.greaterThanOrEqualTo(root.get("occurredAt"), query.from()));
      }
      if (query.to() != null) {
        predicates.add(builder.lessThan(root.get("occurredAt"), query.to()));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
  }

  private Map<UUID, String> loadActorNames(List<AdminAuditLog> entries) {
    Set<UUID> actorIds = new HashSet<>();
    for (AdminAuditLog entry : entries) {
      if (entry.getActorAccountId() != null) {
        actorIds.add(entry.getActorAccountId());
      }
    }
    Map<UUID, String> names = new HashMap<>();
    for (Account account : accountRepository.findAllById(actorIds)) {
      names.put(account.getId(), displayNameOf(account));
    }
    return names;
  }

  private AdminAuditLogResponse toResponse(AdminAuditLog entry, Map<UUID, String> actorNames) {
    AdminAuditLogResponse.Actor actor = null;
    if (entry.getActorAccountId() != null) {
      String name = actorNames.get(entry.getActorAccountId());
      actor = new AdminAuditLogResponse.Actor(entry.getActorAccountId(), name);
    }
    return new AdminAuditLogResponse(
        entry.getId(),
        entry.getOccurredAt(),
        actor,
        entry.getAction(),
        entry.getTargetType(),
        entry.getTargetId(),
        entry.getNote(),
        entry.getMetadata());
  }

  private String displayNameOf(Account account) {
    if (account.getDisplayName() != null && !account.getDisplayName().isBlank()) {
      return account.getDisplayName();
    }
    if (account.getFullName() != null && !account.getFullName().isBlank()) {
      return account.getFullName();
    }
    return account.getEmail();
  }
}
