package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.request.AdminOrganizationChangeRequestQuery;
import com.tickeasy.identity.model.dto.request.AdminOrganizerApplicationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeSupplementRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationSupplementRequest;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.PlatformStaffRole;
import com.tickeasy.identity.model.entity.PlatformStaffRole.PlatformStaffRoleId;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.mapper.OrganizerSensitiveDataMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RolePermissionRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.AdminOrganizationChangeRequestServiceImpl;
import com.tickeasy.identity.service.impl.AdminOrganizerApplicationServiceImpl;
import com.tickeasy.identity.service.impl.PlatformStaffServiceImpl;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * NFR06 for platform staff (account-authorization-business.md 7.1): only active accounts holding a
 * PLATFORM-scope role reach the admin workspace, and every review action checks it before reading
 * or writing any record.
 */
class PlatformStaffAccessTest {

  @Nested
  class RequireActiveStaff {

    private final UUID accountId = UUID.randomUUID();
    private AccountRepository accountRepository;
    private PlatformStaffRoleRepository platformStaffRoleRepository;
    private RoleRepository roleRepository;
    private PlatformStaffService service;

    @BeforeEach
    void setUp() {
      accountRepository = mock(AccountRepository.class);
      platformStaffRoleRepository = mock(PlatformStaffRoleRepository.class);
      roleRepository = mock(RoleRepository.class);
      service =
          new PlatformStaffServiceImpl(
              accountRepository,
              platformStaffRoleRepository,
              roleRepository,
              mock(RolePermissionRepository.class));
    }

    @Test
    void activeAccountWithPlatformRole_isStaff() {
      givenAccount(AccountStatus.ACTIVE);
      givenRole(RoleScope.PLATFORM);

      assertThat(service.requireActiveStaff(accountId).getId()).isEqualTo(accountId);
      assertThat(service.isActiveStaff(accountId)).isTrue();
    }

    @Test
    void accountWithoutRole_isRefused() {
      givenAccount(AccountStatus.ACTIVE);
      when(platformStaffRoleRepository.findByIdAccountId(accountId)).thenReturn(List.of());

      assertStaffRequired();
      assertThat(service.isActiveStaff(accountId)).isFalse();
    }

    /** An organization manager's role row must never open the admin workspace. */
    @Test
    void organizationScopedRole_isRefused() {
      givenAccount(AccountStatus.ACTIVE);
      givenRole(RoleScope.ORGANIZATION);

      assertStaffRequired();
    }

    @Test
    void lockedAccountKeepingItsRole_isRefused() {
      givenAccount(AccountStatus.LOCKED);
      givenRole(RoleScope.PLATFORM);

      assertStaffRequired();
      assertThat(service.isActiveStaff(accountId)).isFalse();
    }

    @Test
    void unknownAccount_isRefused() {
      when(accountRepository.findById(accountId)).thenReturn(Optional.empty());

      assertStaffRequired();
    }

    private void assertStaffRequired() {
      assertThatThrownBy(() -> service.requireActiveStaff(accountId))
          .isInstanceOf(BusinessException.class)
          .extracting(error -> ((BusinessException) error).getErrorCode())
          .isEqualTo(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED);
    }

    private void givenAccount(AccountStatus status) {
      Account account = Account.builder().email("staff@example.com").status(status).build();
      account.setId(accountId);
      when(accountRepository.findById(accountId)).thenReturn(Optional.of(account));
    }

    private void givenRole(RoleScope scope) {
      Role role =
          Role.builder().id(UUID.randomUUID()).code("ROLE").name("Role").scope(scope).build();
      PlatformStaffRole assignment =
          PlatformStaffRole.builder()
              .id(new PlatformStaffRoleId(accountId, role.getId()))
              .assignedAt(Instant.now())
              .build();
      when(platformStaffRoleRepository.findByIdAccountId(accountId))
          .thenReturn(List.of(assignment));
      when(roleRepository.findAllById(any())).thenReturn(List.of(role));
    }
  }

  /** Every review action of both admin queues refuses a non-staff caller before touching data. */
  @Nested
  class ReviewActionsCheckStaffFirst {

    private static final UUID CALLER = UUID.randomUUID();
    private static final UUID RECORD = UUID.randomUUID();

    private PlatformStaffService platformStaffService;
    private OrganizationRepository organizationRepository;
    private OrganizationChangeRequestRepository changeRequestRepository;
    private AccountRepository accountRepository;
    private OutboxWriter outboxWriter;
    private AdminAuditLogService auditLogService;

    private AdminOrganizerApplicationService applications;
    private AdminOrganizationChangeRequestService changeRequests;

    @BeforeEach
    void setUp() {
      platformStaffService = mock(PlatformStaffService.class);
      when(platformStaffService.requireActiveStaff(CALLER))
          .thenThrow(new BusinessException(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED));
      organizationRepository = mock(OrganizationRepository.class);
      changeRequestRepository = mock(OrganizationChangeRequestRepository.class);
      accountRepository = mock(AccountRepository.class);
      outboxWriter = mock(OutboxWriter.class);
      auditLogService = mock(AdminAuditLogService.class);
      PlatformTransactionManager transactionManager = mock(PlatformTransactionManager.class);

      applications =
          new AdminOrganizerApplicationServiceImpl(
              platformStaffService,
              auditLogService,
              organizationRepository,
              accountRepository,
              mock(OrganizationMembershipRepository.class),
              mock(PlatformStaffRoleRepository.class),
              mock(RoleRepository.class),
              mock(OrganizerSensitiveDataMapper.class),
              mock(ObjectStorageService.class),
              mock(OrganizerApplicationEventFactory.class),
              outboxWriter,
              mock(ReviewSlaCalculator.class),
              transactionManager,
              14,
              Duration.ofMinutes(15));
      changeRequests =
          new AdminOrganizationChangeRequestServiceImpl(
              platformStaffService,
              auditLogService,
              changeRequestRepository,
              organizationRepository,
              mock(OrganizationMembershipRepository.class),
              accountRepository,
              mock(RoleRepository.class),
              mock(OrganizationLegalChangeFields.class),
              mock(OrganizationChangeRequestEventFactory.class),
              outboxWriter,
              mock(ReviewSlaCalculator.class),
              transactionManager,
              14);
    }

    static Stream<Arguments> actions() {
      PageRequest page = new PageRequest();
      return Stream.of(
          action(
              "applications.list",
              s ->
                  s.applications.listApplications(
                      CALLER,
                      new AdminOrganizerApplicationQuery(null, null, null, null, null, null, null),
                      page)),
          action("applications.get", s -> s.applications.getApplication(CALLER, RECORD)),
          action("applications.claim", s -> s.applications.claim(CALLER, RECORD)),
          action("applications.release", s -> s.applications.release(CALLER, RECORD)),
          action("applications.approve", s -> s.applications.approve(CALLER, RECORD)),
          action(
              "applications.supplement",
              s ->
                  s.applications.requestSupplement(
                      CALLER,
                      RECORD,
                      new CreateOrganizerApplicationSupplementRequest(List.of("legalName"), "x"))),
          action(
              "applications.reject",
              s ->
                  s.applications.reject(
                      CALLER,
                      RECORD,
                      new CreateOrganizerApplicationRejectionRequest("OTHER", "x"))),
          action(
              "changeRequests.list",
              s ->
                  s.changeRequests.listChangeRequests(
                      CALLER,
                      new AdminOrganizationChangeRequestQuery(
                          null, null, null, null, null, null, null),
                      page)),
          action("changeRequests.get", s -> s.changeRequests.getChangeRequest(CALLER, RECORD)),
          action("changeRequests.claim", s -> s.changeRequests.claim(CALLER, RECORD)),
          action("changeRequests.release", s -> s.changeRequests.release(CALLER, RECORD)),
          action("changeRequests.approve", s -> s.changeRequests.approve(CALLER, RECORD)),
          action(
              "changeRequests.supplement",
              s ->
                  s.changeRequests.requestSupplement(
                      CALLER,
                      RECORD,
                      new CreateOrganizationChangeSupplementRequest(List.of("reason"), "x"))),
          action(
              "changeRequests.reject",
              s ->
                  s.changeRequests.reject(
                      CALLER, RECORD, new CreateOrganizationChangeRejectionRequest("OTHER", "x"))));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("actions")
    void nonStaff_isRefusedBeforeAnyRead(String name, Consumer<ReviewActionsCheckStaffFirst> call) {
      assertThatThrownBy(() -> call.accept(this))
          .isInstanceOf(BusinessException.class)
          .extracting(error -> ((BusinessException) error).getErrorCode())
          .isEqualTo(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED);

      verifyNoInteractions(
          organizationRepository,
          changeRequestRepository,
          accountRepository,
          outboxWriter,
          auditLogService);
    }

    private static Arguments action(String name, Consumer<ReviewActionsCheckStaffFirst> call) {
      return Arguments.of(name, call);
    }
  }
}
