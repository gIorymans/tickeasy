package com.tickeasy.identity.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeSupplementRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationSupplementRequest;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizerSensitiveDataMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminOrganizationChangeRequestService;
import com.tickeasy.identity.service.AdminOrganizerApplicationService;
import com.tickeasy.identity.service.OrganizationChangeRequestEventFactory;
import com.tickeasy.identity.service.OrganizationLegalChangeFields;
import com.tickeasy.identity.service.OrganizerApplicationEventFactory;
import com.tickeasy.identity.service.OrganizerApplicationSupplementDeadlineService;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.ReviewSlaCalculator;
import com.tickeasy.identity.service.SystemParameterValuesReader;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.PlatformTransactionManager;

class ReviewParameterDeadlineTest {

  private static final UUID STAFF_ID = UUID.randomUUID();
  private static final UUID APPLICANT_ID = UUID.randomUUID();
  private static final UUID ORG_ID = UUID.randomUUID();

  private SystemParameterValuesReader valuesReader;

  @BeforeEach
  void setUp() {
    valuesReader = mock(SystemParameterValuesReader.class);
  }

  @Nested
  class OrganizerApplicationSupplementDeadline {

    private OrganizationRepository organizationRepository;
    private AccountRepository accountRepository;
    private AdminOrganizerApplicationService service;

    @BeforeEach
    void setUp() {
      organizationRepository = mock(OrganizationRepository.class);
      accountRepository = mock(AccountRepository.class);
      PlatformStaffService platformStaffService = mock(PlatformStaffService.class);
      givenApplicant();
      service =
          new AdminOrganizerApplicationServiceImpl(
              platformStaffService,
              mock(AdminAuditLogService.class),
              organizationRepository,
              accountRepository,
              mock(OrganizationMembershipRepository.class),
              mock(PlatformStaffRoleRepository.class),
              mock(RoleRepository.class),
              mock(OrganizerSensitiveDataMapper.class),
              mock(ObjectStorageService.class),
              mock(OrganizerApplicationEventFactory.class),
              mock(OutboxWriter.class),
              mock(ReviewSlaCalculator.class),
              valuesReader,
              mock(PlatformTransactionManager.class),
              Duration.ofMinutes(15));
    }

    @Test
    @DisplayName("The supplement deadline uses the current parameter for new requests only")
    void supplementDeadlineUsesCurrentParameter() {
      givenSupplementDeadlineDays(14);
      Organization first = claimedApplication();
      Instant beforeFirst = Instant.now();

      service.requestSupplement(STAFF_ID, first.getId(), supplementRequest());

      Instant firstDeadline = first.getSupplementDeadlineAt();
      assertThat(firstDeadline)
          .isBetween(
              beforeFirst.plus(Duration.ofDays(14)), Instant.now().plus(Duration.ofDays(14)));

      givenSupplementDeadlineDays(10);
      Organization second = claimedApplication();
      Instant beforeSecond = Instant.now();

      service.requestSupplement(STAFF_ID, second.getId(), supplementRequest());

      assertThat(second.getSupplementDeadlineAt())
          .isBetween(
              beforeSecond.plus(Duration.ofDays(10)), Instant.now().plus(Duration.ofDays(10)));
      assertThat(first.getSupplementDeadlineAt()).isEqualTo(firstDeadline);
    }

    private void givenSupplementDeadlineDays(int days) {
      when(valuesReader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays"))
          .thenReturn(days);
    }

    private Organization claimedApplication() {
      Organization application =
          Organization.builder()
              .ownerAccountId(APPLICANT_ID)
              .verificationStatus(VerificationStatus.REVIEWING)
              .claimedBy(STAFF_ID)
              .submittedAt(Instant.now().minus(Duration.ofDays(1)))
              .build();
      application.setId(UUID.randomUUID());
      when(organizationRepository.findById(application.getId()))
          .thenReturn(Optional.of(application));
      return application;
    }

    private void givenApplicant() {
      Account applicant =
          Account.builder().email("applicant@example.com").status(AccountStatus.ACTIVE).build();
      applicant.setId(APPLICANT_ID);
      when(accountRepository.findById(APPLICANT_ID)).thenReturn(Optional.of(applicant));
    }

    private CreateOrganizerApplicationSupplementRequest supplementRequest() {
      return new CreateOrganizerApplicationSupplementRequest(
          List.of("legalName"), "Please send it");
    }
  }

  @Nested
  class OrganizationChangeRequestSupplementDeadline {

    private OrganizationChangeRequestRepository changeRequestRepository;
    private OrganizationRepository organizationRepository;
    private AccountRepository accountRepository;
    private AdminOrganizationChangeRequestService service;

    @BeforeEach
    void setUp() {
      changeRequestRepository = mock(OrganizationChangeRequestRepository.class);
      organizationRepository = mock(OrganizationRepository.class);
      accountRepository = mock(AccountRepository.class);
      givenOrganization();
      givenRequester();
      service =
          new AdminOrganizationChangeRequestServiceImpl(
              mock(PlatformStaffService.class),
              mock(AdminAuditLogService.class),
              changeRequestRepository,
              organizationRepository,
              mock(OrganizationMembershipRepository.class),
              accountRepository,
              mock(RoleRepository.class),
              mock(OrganizationLegalChangeFields.class),
              mock(OrganizationChangeRequestEventFactory.class),
              mock(OutboxWriter.class),
              mock(ReviewSlaCalculator.class),
              valuesReader,
              mock(PlatformTransactionManager.class));
    }

    @Test
    @DisplayName("A change request stores the deadline from the current parameter")
    void supplementDeadlineUsesCurrentParameter() {
      when(valuesReader.readInt(SystemParameterGroup.REVIEW, "supplementDeadlineDays"))
          .thenReturn(10);
      OrganizationChangeRequest changeRequest = claimedChangeRequest();
      Instant before = Instant.now();

      service.requestSupplement(STAFF_ID, changeRequest.getId(), supplementRequest());

      assertThat(changeRequest.getSupplementDeadlineAt())
          .isBetween(before.plus(Duration.ofDays(10)), Instant.now().plus(Duration.ofDays(10)));
    }

    private OrganizationChangeRequest claimedChangeRequest() {
      OrganizationChangeRequest changeRequest =
          OrganizationChangeRequest.builder()
              .orgId(ORG_ID)
              .requestedBy(APPLICANT_ID)
              .requestType(ChangeRequestType.LEGAL_AND_BANK_CHANGE)
              .status(ChangeRequestStatus.REVIEWING)
              .claimedBy(STAFF_ID)
              .build();
      changeRequest.setId(UUID.randomUUID());
      when(changeRequestRepository.findById(changeRequest.getId()))
          .thenReturn(Optional.of(changeRequest));
      return changeRequest;
    }

    private void givenOrganization() {
      Organization organization = Organization.builder().displayName("Org").build();
      organization.setId(ORG_ID);
      when(organizationRepository.findById(ORG_ID)).thenReturn(Optional.of(organization));
    }

    private void givenRequester() {
      Account requester =
          Account.builder().email("requester@example.com").status(AccountStatus.ACTIVE).build();
      requester.setId(APPLICANT_ID);
      when(accountRepository.findById(APPLICANT_ID)).thenReturn(Optional.of(requester));
    }

    private CreateOrganizationChangeSupplementRequest supplementRequest() {
      return new CreateOrganizationChangeSupplementRequest(List.of("legalName"), "Please send it");
    }
  }

  @Nested
  class ReminderWindow {

    private OrganizationRepository organizationRepository;
    private OrganizerApplicationSupplementDeadlineService service;

    @BeforeEach
    void setUp() {
      organizationRepository = mock(OrganizationRepository.class);
      when(organizationRepository.findSupplementReminderDueIds(any(), any(), any()))
          .thenReturn(List.of());
      service =
          new OrganizerApplicationSupplementDeadlineServiceImpl(
              organizationRepository,
              mock(AccountRepository.class),
              mock(AdminAuditLogService.class),
              mock(OrganizerApplicationEventFactory.class),
              mock(OutboxWriter.class),
              valuesReader,
              mock(PlatformTransactionManager.class));
    }

    @Test
    @DisplayName("The reminder window follows the parameter on every run")
    void reminderWindowFollowsParameter() {
      Instant now = Instant.parse("2026-11-30T02:00:00Z");

      when(valuesReader.readInt(SystemParameterGroup.REVIEW, "supplementReminderDays"))
          .thenReturn(3);
      service.sendReminders(now);
      assertThat(remindBeforeOfLastRun()).isEqualTo(now.plus(Duration.ofDays(3)));

      when(valuesReader.readInt(SystemParameterGroup.REVIEW, "supplementReminderDays"))
          .thenReturn(5);
      service.sendReminders(now);
      assertThat(remindBeforeOfLastRun()).isEqualTo(now.plus(Duration.ofDays(5)));
    }

    private Instant remindBeforeOfLastRun() {
      ArgumentCaptor<Instant> remindBefore = ArgumentCaptor.forClass(Instant.class);
      verify(organizationRepository, atLeastOnce())
          .findSupplementReminderDueIds(any(), remindBefore.capture(), any(Pageable.class));
      List<Instant> captured = remindBefore.getAllValues();
      return captured.getLast();
    }
  }
}
