package com.tickeasy.identity.service.impl;

import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.OrganizerApplicationEventFactory;
import com.tickeasy.identity.service.OrganizerApplicationSupplementDeadlineService;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Each application is handled in its own transaction and re-checked after loading. The optimistic
 * lock on {@code organizations.version} makes a concurrent resubmission, staff action or second
 * service instance win cleanly: the losing update rolls back with its event and is skipped.
 */
@Slf4j
@Service
public class OrganizerApplicationSupplementDeadlineServiceImpl
    implements OrganizerApplicationSupplementDeadlineService {

  private static final int BATCH_SIZE = 100;

  private final OrganizationRepository organizationRepository;
  private final AccountRepository accountRepository;
  private final AdminAuditLogService auditLogService;
  private final OrganizerApplicationEventFactory eventFactory;
  private final OutboxWriter outboxWriter;
  private final TransactionTemplate transactionTemplate;
  private final Duration reminderWindow;

  public OrganizerApplicationSupplementDeadlineServiceImpl(
      OrganizationRepository organizationRepository,
      AccountRepository accountRepository,
      AdminAuditLogService auditLogService,
      OrganizerApplicationEventFactory eventFactory,
      OutboxWriter outboxWriter,
      PlatformTransactionManager transactionManager,
      @Value("${tickeasy.admin.supplement-reminder-days:3}") int reminderDays) {
    this.organizationRepository = organizationRepository;
    this.accountRepository = accountRepository;
    this.auditLogService = auditLogService;
    this.eventFactory = eventFactory;
    this.outboxWriter = outboxWriter;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
    this.reminderWindow = Duration.ofDays(reminderDays);
  }

  @Override
  public int sendReminders(Instant now) {
    List<UUID> dueIds =
        organizationRepository.findSupplementReminderDueIds(
            now, now.plus(reminderWindow), Pageable.ofSize(BATCH_SIZE));
    int reminded = 0;
    for (UUID applicationId : dueIds) {
      if (runIsolated(applicationId, () -> remind(applicationId, now))) {
        reminded++;
      }
    }
    return reminded;
  }

  @Override
  public int expireOverdue(Instant now) {
    List<UUID> overdueIds =
        organizationRepository.findSupplementExpiredIds(now, Pageable.ofSize(BATCH_SIZE));
    int expired = 0;
    for (UUID applicationId : overdueIds) {
      if (runIsolated(applicationId, () -> expire(applicationId, now))) {
        expired++;
      }
    }
    return expired;
  }

  private boolean remind(UUID applicationId, Instant now) {
    Organization application = organizationRepository.findById(applicationId).orElse(null);
    if (application == null
        || application.getVerificationStatus() != VerificationStatus.NEED_INFO
        || application.getSupplementRemindedAt() != null
        || !application.getSupplementDeadlineAt().isAfter(now)) {
      return false;
    }
    Account applicant = accountRepository.findById(application.getOwnerAccountId()).orElse(null);
    if (applicant == null) {
      return false;
    }
    application.setSupplementRemindedAt(now);
    organizationRepository.saveAndFlush(application);
    outboxWriter.write(eventFactory.supplementReminder(application, applicant));
    log.info("Supplement deadline reminder queued for organizer application {}", applicationId);
    return true;
  }

  private boolean expire(UUID applicationId, Instant now) {
    Organization application = organizationRepository.findById(applicationId).orElse(null);
    if (application == null
        || application.getVerificationStatus() != VerificationStatus.NEED_INFO
        || application.getSupplementDeadlineAt().isAfter(now)) {
      return false;
    }
    // Supplement fields and note stay as the record of what was never provided.
    application.setVerificationStatus(VerificationStatus.EXPIRED);
    organizationRepository.saveAndFlush(application);

    Account applicant = accountRepository.findById(application.getOwnerAccountId()).orElse(null);
    if (applicant != null) {
      outboxWriter.write(eventFactory.applicationExpired(application, applicant, now));
    }
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("supplementDeadlineAt", application.getSupplementDeadlineAt().toString());
    auditLogService.record(
        null,
        AdminAuditAction.EXPIRED,
        AdminAuditTargetType.ORGANIZER_APPLICATION,
        applicationId.toString(),
        null,
        metadata);
    log.info("Organizer application {} expired after its supplement deadline", applicationId);
    return true;
  }

  /** One failing application must not stop the rest of the batch. */
  private boolean runIsolated(UUID applicationId, Supplier<Boolean> action) {
    try {
      return Boolean.TRUE.equals(transactionTemplate.execute(status -> action.get()));
    } catch (OptimisticLockingFailureException exception) {
      log.info("Organizer application {} changed concurrently; skipped", applicationId);
      return false;
    } catch (RuntimeException exception) {
      log.error("Supplement deadline handling failed for application {}", applicationId, exception);
      return false;
    }
  }
}
