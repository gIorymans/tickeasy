package com.tickeasy.catalog.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.service.AdminEventService;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;

class AdminEventQueryAuthorizationTest {

  private static final UUID USER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORG_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  private AdminEventService adminEvents;
  private AdminEventQueryController controller;

  @BeforeEach
  void setUp() {
    adminEvents = mock(AdminEventService.class);
    AspectJProxyFactory factory =
        new AspectJProxyFactory(new AdminEventQueryController(adminEvents));
    factory.setProxyTargetClass(true);
    factory.addAspect(new RequireRoleAspect());
    controller = factory.getProxy();
  }

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  @DisplayName("Every non platform admin role is rejected with 403 on list and detail")
  void rejectsNonPlatformAdminRoles() {
    for (UserRole role :
        List.of(
            UserRole.ROLE_USER,
            UserRole.ORG_MANAGER,
            UserRole.EVENT_MANAGER,
            UserRole.CHECKIN_STAFF)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(role.name()), ORG_ID));

      assertThatThrownBy(() -> controller.list(new AdminEventListQuery()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> controller.getDetail(EVENT_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
    }

    verifyNoInteractions(adminEvents);
  }

  @Test
  @DisplayName("Platform admins reach both reads")
  void allowsPlatformAdmin() {
    UserContextHolder.set(
        new UserContext(USER_ID, List.of(UserRole.PLATFORM_ADMIN.name()), ORG_ID));
    PageResponse<AdminEventSummaryResponse> page = PageResponse.of(List.of(), 0, 20, 0);
    when(adminEvents.list(any(AdminEventListQuery.class))).thenReturn(page);
    when(adminEvents.getDetail(eq(EVENT_ID))).thenReturn(null);

    assertThat(controller.list(new AdminEventListQuery()).getBody().getData()).isEqualTo(page);
    assertThat(controller.getDetail(EVENT_ID.toString()).getBody().getData()).isNull();

    verify(adminEvents).list(any(AdminEventListQuery.class));
    verify(adminEvents).getDetail(EVENT_ID);
  }
}
