package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.dto.request.AdminSearchRequest;
import com.tickeasy.identity.model.dto.response.AdminQueueCountsResponse;
import com.tickeasy.identity.model.dto.response.AdminSearchResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.AdminWorkspaceService;
import com.tickeasy.identity.service.PlatformStaffService;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Queue counts follow the review SLA of account-authorization-business.md 3.2. */
@Service
public class AdminWorkspaceServiceImpl implements AdminWorkspaceService {

  private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
  private static final int DEFAULT_SEARCH_LIMIT = 5;
  private static final int MIN_SEARCH_TERM_LENGTH = 2;
  private static final char LIKE_ESCAPE = '!';
  private static final List<VerificationStatus> OPEN_APPLICATION_STATUSES =
      List.of(VerificationStatus.PENDING, VerificationStatus.REVIEWING);
  private static final List<ChangeRequestStatus> OPEN_CHANGE_REQUEST_STATUSES =
      List.of(ChangeRequestStatus.PENDING, ChangeRequestStatus.REVIEWING);

  private final PlatformStaffService platformStaffService;
  private final AccountRepository accountRepository;
  private final OrganizationRepository organizationRepository;
  private final OrganizationChangeRequestRepository changeRequestRepository;
  private final int slaBusinessDays;

  public AdminWorkspaceServiceImpl(
      PlatformStaffService platformStaffService,
      AccountRepository accountRepository,
      OrganizationRepository organizationRepository,
      OrganizationChangeRequestRepository changeRequestRepository,
      @Value("${tickeasy.admin.review-sla-business-days:2}") int slaBusinessDays) {
    this.platformStaffService = platformStaffService;
    this.accountRepository = accountRepository;
    this.organizationRepository = organizationRepository;
    this.changeRequestRepository = changeRequestRepository;
    this.slaBusinessDays = slaBusinessDays;
  }

  /**
   * PENDING items are unclaimed and REVIEWING items are claimed; both wait for a decision. An item
   * is overdue once it has waited longer than the SLA since its latest submission. Change requests
   * have no resubmission yet, so their creation time starts the SLA.
   */
  @Override
  @Transactional(readOnly = true)
  public AdminQueueCountsResponse getQueueCounts(UUID staffAccountId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Instant overdueBefore = subtractBusinessDays(Instant.now(), slaBusinessDays);

    long applicationPending =
        organizationRepository.countByVerificationStatusIn(OPEN_APPLICATION_STATUSES);
    long applicationUnclaimed =
        organizationRepository.countByVerificationStatusIn(List.of(VerificationStatus.PENDING));
    long applicationOverdue =
        organizationRepository.countByVerificationStatusInAndSubmittedAtBefore(
            OPEN_APPLICATION_STATUSES, overdueBefore);

    long changePending = changeRequestRepository.countByStatusIn(OPEN_CHANGE_REQUEST_STATUSES);
    long changeUnclaimed =
        changeRequestRepository.countByStatusIn(List.of(ChangeRequestStatus.PENDING));
    long changeOverdue =
        changeRequestRepository.countByStatusInAndCreatedAtBefore(
            OPEN_CHANGE_REQUEST_STATUSES, overdueBefore);

    AdminQueueCountsResponse.QueueCount applications =
        new AdminQueueCountsResponse.QueueCount(
            applicationPending, applicationUnclaimed, applicationOverdue);
    AdminQueueCountsResponse.QueueCount changeRequests =
        new AdminQueueCountsResponse.QueueCount(changePending, changeUnclaimed, changeOverdue);
    return new AdminQueueCountsResponse(applications, changeRequests, slaBusinessDays);
  }

  /**
   * A UUID term looks up account, organization and change request ids exactly. Any other term
   * matches emails and organization names by substring and tax codes by prefix. Draft applications
   * are never returned because they have not been submitted for review.
   */
  @Override
  @Transactional(readOnly = true)
  public AdminSearchResponse search(UUID staffAccountId, AdminSearchRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    String term = request.q().trim();
    if (term.length() < MIN_SEARCH_TERM_LENGTH) {
      throw new BusinessException(ErrorCode.ADMIN_SEARCH_QUERY_INVALID);
    }
    int limit = request.limit() == null ? DEFAULT_SEARCH_LIMIT : request.limit();

    Optional<UUID> recordId = parseUuid(term);
    if (recordId.isPresent()) {
      return searchById(recordId.get());
    }

    String containsPattern = "%" + escapeLike(term.toLowerCase(Locale.ROOT)) + "%";
    String taxCodePattern = escapeLike(term) + "%";
    Pageable firstPage = Pageable.ofSize(limit);

    List<AdminSearchResponse.User> users = new ArrayList<>();
    for (Account account : accountRepository.searchByEmail(containsPattern, firstPage)) {
      users.add(toUserResult(account));
    }

    List<AdminSearchResponse.Organization> organizations = new ArrayList<>();
    List<Organization> matchedOrganizations =
        organizationRepository.searchSubmitted(containsPattern, taxCodePattern, firstPage);
    for (Organization organization : matchedOrganizations) {
      organizations.add(toOrganizationResult(organization));
    }

    return new AdminSearchResponse(users, organizations, List.of());
  }

  private AdminSearchResponse searchById(UUID id) {
    List<AdminSearchResponse.User> users = new ArrayList<>();
    accountRepository.findById(id).ifPresent(account -> users.add(toUserResult(account)));

    List<AdminSearchResponse.Organization> organizations = new ArrayList<>();
    Optional<Organization> organization =
        organizationRepository
            .findById(id)
            .filter(found -> found.getVerificationStatus() != VerificationStatus.DRAFT);
    organization.ifPresent(found -> organizations.add(toOrganizationResult(found)));

    List<AdminSearchResponse.OrganizationChangeRequest> changeRequests = new ArrayList<>();
    Optional<OrganizationChangeRequest> changeRequest = changeRequestRepository.findById(id);
    changeRequest.ifPresent(found -> changeRequests.add(toChangeRequestResult(found)));

    return new AdminSearchResponse(users, organizations, changeRequests);
  }

  private AdminSearchResponse.User toUserResult(Account account) {
    return new AdminSearchResponse.User(
        account.getId(),
        account.getEmail(),
        account.getDisplayName(),
        account.getFullName(),
        account.getStatus());
  }

  private AdminSearchResponse.Organization toOrganizationResult(Organization organization) {
    return new AdminSearchResponse.Organization(
        organization.getId(),
        organization.getLegalName(),
        organization.getDisplayName(),
        organization.getTaxCode(),
        organization.getOrgType(),
        organization.getVerificationStatus(),
        organization.getStatus(),
        organization.getSubmittedAt());
  }

  private AdminSearchResponse.OrganizationChangeRequest toChangeRequestResult(
      OrganizationChangeRequest changeRequest) {
    String organizationName =
        organizationRepository
            .findById(changeRequest.getOrgId())
            .map(Organization::getLegalName)
            .orElse(null);
    return new AdminSearchResponse.OrganizationChangeRequest(
        changeRequest.getId(),
        changeRequest.getOrgId(),
        organizationName,
        changeRequest.getRequestType(),
        changeRequest.getStatus(),
        changeRequest.getCreatedAt());
  }

  /**
   * Walks back day by day in Vietnam time, counting only Monday to Friday. Items submitted before
   * the returned instant have waited longer than {@code businessDays}. Public holidays are not
   * excluded yet.
   */
  private Instant subtractBusinessDays(Instant now, int businessDays) {
    ZonedDateTime cursor = now.atZone(BUSINESS_ZONE);
    int remaining = businessDays;
    while (remaining > 0) {
      cursor = cursor.minusDays(1);
      DayOfWeek day = cursor.getDayOfWeek();
      if (day != DayOfWeek.SATURDAY && day != DayOfWeek.SUNDAY) {
        remaining--;
      }
    }
    return cursor.toInstant();
  }

  /** Only the canonical 36-character form counts; UUID.fromString also accepts short forms. */
  private Optional<UUID> parseUuid(String term) {
    if (term.length() != 36) {
      return Optional.empty();
    }
    try {
      return Optional.of(UUID.fromString(term));
    } catch (IllegalArgumentException exception) {
      return Optional.empty();
    }
  }

  /** Escapes LIKE wildcards so the term is matched literally. */
  private String escapeLike(String value) {
    StringBuilder escaped = new StringBuilder(value.length());
    for (char character : value.toCharArray()) {
      if (character == LIKE_ESCAPE || character == '%' || character == '_') {
        escaped.append(LIKE_ESCAPE);
      }
      escaped.append(character);
    }
    return escaped.toString();
  }
}
