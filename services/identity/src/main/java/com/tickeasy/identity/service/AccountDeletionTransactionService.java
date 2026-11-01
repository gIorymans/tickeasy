package com.tickeasy.identity.service;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Owns the database transaction that anonymizes an account and appends its outbox event. */
@Service
@RequiredArgsConstructor
public class AccountDeletionTransactionService {

  private static final String DELETED_EMAIL_DOMAIN = "@deleted.tickeasy.local";
  private static final String DELETED_USER_NAME = "Deleted User";

  private final AccountRepository accountRepository;
  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final AccountDeletionEventFactory eventFactory;
  private final OutboxWriter outboxWriter;

  /** Applies every relational deletion change and its domain event atomically. */
  @Transactional
  public void deleteAccount(UUID accountId) {
    Account account =
        accountRepository
            .findByIdForUpdate(accountId)
            .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
    List<OrganizationMembership> activeMemberships =
        organizationMembershipRepository.findByAccountIdAndStatus(
            accountId, MembershipStatus.ACTIVE);

    boolean representativeMembership =
        activeMemberships.stream().anyMatch(OrganizationMembership::isRepresentative);
    if (representativeMembership
        || !organizationRepository
            .findByOwnerAccountIdAndStatusNot(accountId, OrganizationStatus.CLOSED)
            .isEmpty()) {
      throw new BusinessException(ErrorCode.ACCOUNT_DELETION_NOT_ELIGIBLE);
    }

    Instant deletedAt = Instant.now();
    account.setStatus(AccountStatus.DELETED);
    account.setDeletedAt(deletedAt);
    account.setEmail("deleted+" + accountId + DELETED_EMAIL_DOMAIN);
    account.setPhone(null);
    account.setFullName(DELETED_USER_NAME);
    account.setDisplayName(DELETED_USER_NAME);
    account.setPasswordHash(null);
    account.setGoogleId(null);
    account.setAvatarKey(null);

    activeMemberships.forEach(
        membership -> {
          membership.setStatus(MembershipStatus.IN_ACTIVE);
          membership.setLeftAt(deletedAt);
        });

    accountRepository.save(account);
    organizationMembershipRepository.saveAll(activeMemberships);
    outboxWriter.write(eventFactory.accountDeleted(accountId, deletedAt));
  }
}
