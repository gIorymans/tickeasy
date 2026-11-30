package com.tickeasy.identity.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.util.BusinessDays;
import com.tickeasy.identity.model.dto.response.AdminQueueCountsResponse;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.ReviewSlaCalculator;
import com.tickeasy.identity.service.SystemParameterValuesReader;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AdminWorkspaceSlaTest {

  private static final UUID STAFF_ID = UUID.randomUUID();

  private OrganizationRepository organizationRepository;
  private OrganizationChangeRequestRepository changeRequestRepository;
  private SystemParameterValuesReader valuesReader;
  private ReviewSlaCalculator slaCalculator;
  private AdminWorkspaceServiceImpl service;

  @BeforeEach
  void setUp() {
    organizationRepository = mock(OrganizationRepository.class);
    changeRequestRepository = mock(OrganizationChangeRequestRepository.class);
    valuesReader = mock(SystemParameterValuesReader.class);
    slaCalculator = new ReviewSlaCalculator(valuesReader);
    service =
        new AdminWorkspaceServiceImpl(
            mock(PlatformStaffService.class),
            mock(AccountRepository.class),
            organizationRepository,
            changeRequestRepository,
            slaCalculator);
  }

  @Test
  @DisplayName("Queue counts report the current SLA and read the parameter only once")
  void queueCountsFollowCurrentSla() {
    when(valuesReader.readInt(SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays"))
        .thenReturn(3);

    Instant before = Instant.now();
    AdminQueueCountsResponse response = service.getQueueCounts(STAFF_ID);
    Instant after = Instant.now();

    assertThat(response.slaBusinessDays()).isEqualTo(3);
    verify(valuesReader, times(1))
        .readInt(SystemParameterGroup.REVIEW, "organizerApplicationSlaBusinessDays");

    ArgumentCaptor<Instant> applicationOverdueBefore = ArgumentCaptor.forClass(Instant.class);
    verify(organizationRepository)
        .countByVerificationStatusInAndSubmittedAtBefore(any(), applicationOverdueBefore.capture());
    assertThat(applicationOverdueBefore.getValue())
        .isBetween(BusinessDays.minus(before, 3), BusinessDays.minus(after, 3));

    ArgumentCaptor<Instant> changeOverdueBefore = ArgumentCaptor.forClass(Instant.class);
    verify(changeRequestRepository)
        .countByStatusInAndCreatedAtBefore(any(), changeOverdueBefore.capture());
    assertThat(changeOverdueBefore.getValue())
        .isBetween(BusinessDays.minus(before, 3), BusinessDays.minus(after, 3));
  }
}
