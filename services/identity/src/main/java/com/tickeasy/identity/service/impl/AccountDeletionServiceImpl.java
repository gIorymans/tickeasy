package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.grpc.AccountConstraintGrpcAdapter;
import com.tickeasy.identity.model.dto.response.DeleteAccountResponse;
import com.tickeasy.identity.model.dto.response.DeletionEligibilityReason;
import com.tickeasy.identity.model.dto.response.DeletionEligibilityResponse;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.AccountDeletionService;
import com.tickeasy.identity.service.AccountDeletionTransactionService;
import com.tickeasy.identity.service.AuthSessionService;
import io.grpc.StatusRuntimeException;
import io.jsonwebtoken.Claims;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class AccountDeletionServiceImpl implements AccountDeletionService {

  private static final String UPCOMING_TICKETS = "HAS_UPCOMING_VALID_TICKETS";
  private static final String PENDING_REFUNDS = "HAS_PENDING_REFUNDS";
  private static final String ORGANIZATION_REPRESENTATIVE = "IS_ORGANIZATION_REPRESENTATIVE";

  private final AccountRepository accountRepository;
  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final AccountConstraintGrpcAdapter accountConstraintGrpcAdapter;
  private final AccountDeletionTransactionService transactionService;
  private final AuthSessionService authSessionService;
  private final JwtTokenProvider jwtTokenProvider;

  @Override
  public DeletionEligibilityResponse checkEligibility(UUID accountId) {
    if (!accountRepository.existsById(accountId)) {
      throw new ResourceNotFoundException("Account not found");
    }

    List<DeletionEligibilityReason> reasons = new ArrayList<>();
    try {
      if (accountConstraintGrpcAdapter.hasUpcomingValidTickets(accountId)) {
        reasons.add(
            reason(
                UPCOMING_TICKETS,
                "Wait for the event to finish or refund the valid tickets before deleting account"));
      }
      if (accountConstraintGrpcAdapter.hasPendingRefunds(accountId)) {
        reasons.add(
            reason(
                PENDING_REFUNDS,
                "Wait for pending refund requests to finish before deleting account"));
      }
    } catch (StatusRuntimeException exception) {
      log.warn(
          "Cross-service account deletion constraints are unavailable for account {}", accountId);
      throw new BusinessException(ErrorCode.ACCOUNT_CONSTRAINT_CHECK_UNAVAILABLE);
    }

    boolean representativeMembership =
        organizationMembershipRepository.existsByAccountIdAndStatusAndIsRepresentativeTrue(
            accountId, MembershipStatus.ACTIVE);
    if (representativeMembership
        || organizationRepository.existsByOwnerAccountIdAndStatusNot(
            accountId, OrganizationStatus.CLOSED)) {
      reasons.add(
          reason(
              ORGANIZATION_REPRESENTATIVE,
              "Transfer representative role or close the organization before deleting account"));
    }

    return DeletionEligibilityResponse.builder()
        .eligible(reasons.isEmpty())
        .reasons(List.copyOf(reasons))
        .build();
  }

  @Override
  public DeleteAccountResponse deleteAccount(UUID accountId, String accessToken) {
    validateAccessToken(accountId, accessToken);
    DeletionEligibilityResponse eligibility = checkEligibility(accountId);
    if (!eligibility.isEligible()) {
      throw new BusinessException(ErrorCode.ACCOUNT_DELETION_NOT_ELIGIBLE);
    }

    transactionService.deleteAccount(accountId);
    try {
      authSessionService.logout(accountId, accessToken, null);
    } catch (RuntimeException exception) {
      log.error(
          "Account was deleted but session cleanup failed for account {}", accountId, exception);
      throw exception;
    }
    return DeleteAccountResponse.builder().deleted(true).build();
  }

  private DeletionEligibilityReason reason(String code, String message) {
    return DeletionEligibilityReason.builder().code(code).message(message).build();
  }

  private void validateAccessToken(UUID accountId, String accessToken) {
    try {
      Claims claims = jwtTokenProvider.getClaimsFromToken(accessToken);
      if (!accountId.toString().equals(claims.getSubject())
          || !StringUtils.hasText(claims.getId())
          || claims.getExpiration() == null) {
        throw new UnauthorizedException();
      }
    } catch (UnauthorizedException exception) {
      throw exception;
    } catch (Exception exception) {
      throw new UnauthorizedException();
    }
  }
}
