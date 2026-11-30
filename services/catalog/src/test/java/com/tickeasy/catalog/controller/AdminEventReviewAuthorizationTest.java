package com.tickeasy.catalog.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.dto.event.AdminEventReviewCountsResponse;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.service.AdminEventReviewCountsService;
import com.tickeasy.catalog.service.EventChangeRequestService;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;

class AdminEventReviewAuthorizationTest {

  private static final UUID USER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORG_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final String REQUEST_ID = new ObjectId().toHexString();

  private EventChangeRequestService changeRequests;
  private AdminEventReviewCountsService reviewCounts;
  private AdminEventChangeRequestController changeRequestController;
  private AdminEventReviewCountsController countsController;

  @BeforeEach
  void setUp() {
    changeRequests = mock(EventChangeRequestService.class);
    reviewCounts = mock(AdminEventReviewCountsService.class);

    AspectJProxyFactory releaseFactory =
        new AspectJProxyFactory(new AdminEventChangeRequestController(changeRequests));
    releaseFactory.setProxyTargetClass(true);
    releaseFactory.addAspect(new RequireRoleAspect());
    changeRequestController = releaseFactory.getProxy();

    AspectJProxyFactory countsFactory =
        new AspectJProxyFactory(new AdminEventReviewCountsController(reviewCounts));
    countsFactory.setProxyTargetClass(true);
    countsFactory.addAspect(new RequireRoleAspect());
    countsController = countsFactory.getProxy();
  }

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  @DisplayName("Every non platform admin role is rejected with 403 on release and counts")
  void rejectsNonPlatformAdminRoles() {
    for (UserRole role :
        List.of(
            UserRole.ROLE_USER,
            UserRole.ORG_MANAGER,
            UserRole.EVENT_MANAGER,
            UserRole.CHECKIN_STAFF)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(role.name()), ORG_ID));

      assertThatThrownBy(() -> changeRequestController.release(REQUEST_ID))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> countsController.getCounts()).isInstanceOf(ForbiddenException.class);
    }

    verifyNoInteractions(changeRequests, reviewCounts);
  }

  @Test
  @DisplayName("Platform admins reach both services with their account id")
  void allowsPlatformAdmin() {
    UserContextHolder.set(
        new UserContext(USER_ID, List.of(UserRole.PLATFORM_ADMIN.name()), ORG_ID));
    EventChangeRequestResponse released =
        EventChangeRequestResponse.fromEntity(
            EventChangeRequest.builder()
                .id(new ObjectId(REQUEST_ID))
                .status(EventChangeRequest.Status.PENDING)
                .revision(2L)
                .build());
    AdminEventReviewCountsResponse counts =
        new AdminEventReviewCountsResponse(
            new AdminEventReviewCountsResponse.QueueCount(1, 1, 0),
            new AdminEventReviewCountsResponse.QueueCount(2, 0, 1),
            2);
    when(changeRequests.release(eq(USER_ID), eq(REQUEST_ID))).thenReturn(released);
    when(reviewCounts.getCounts()).thenReturn(counts);

    assertThat(changeRequestController.release(REQUEST_ID).getBody().getData()).isEqualTo(released);
    assertThat(countsController.getCounts().getBody().getData()).isEqualTo(counts);

    verify(changeRequests).release(USER_ID, REQUEST_ID);
    verify(reviewCounts).getCounts();
  }
}
