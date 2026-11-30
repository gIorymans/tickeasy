package com.tickeasy.catalog.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;

class AdminSystemParameterAuthorizationTest {

  private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");

  private AdminSystemParameterService service;
  private AdminSystemParameterController controller;

  @BeforeEach
  void setUp() {
    service = mock(AdminSystemParameterService.class);
    AspectJProxyFactory factory =
        new AspectJProxyFactory(new AdminSystemParameterController(service));
    factory.setProxyTargetClass(true);
    factory.addAspect(new RequireRoleAspect());
    controller = factory.getProxy();
  }

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  @DisplayName("Every non platform admin role is rejected with 403 on all three endpoints")
  void rejectsNonPlatformAdminRoles() {
    UpdateSystemParameterValuesRequest request =
        new UpdateSystemParameterValuesRequest(Map.of("waitingRoomThreshold", 6_000));

    for (UserRole role :
        List.of(
            UserRole.ROLE_USER,
            UserRole.ORG_MANAGER,
            UserRole.EVENT_MANAGER,
            UserRole.CHECKIN_STAFF)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(role.name()), ORG_ID));

      assertThatThrownBy(() -> controller.getGroup("finance"))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> controller.updateGroup("finance", request))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> controller.listHistory("finance", new PageRequest(0, 20)))
          .isInstanceOf(ForbiddenException.class);
    }

    verifyNoInteractions(service);
  }

  @Test
  @DisplayName("Platform admins reach the service with their account id")
  void allowsPlatformAdmin() {
    UserContextHolder.set(
        new UserContext(USER_ID, List.of(UserRole.PLATFORM_ADMIN.name()), ORG_ID));
    when(service.getGroup("finance"))
        .thenReturn(
            new SystemParameterGroupResponse(
                "finance", Map.of("buyerCancellationMaxRefundRateBp", 8_000), null, null));
    when(service.updateGroup(eq(USER_ID), eq("finance"), any()))
        .thenReturn(
            new SystemParameterGroupResponse(
                "finance", Map.of("buyerCancellationMaxRefundRateBp", 9_000), null, null));

    assertThat(controller.getGroup("finance").getBody().getData().values())
        .containsEntry("buyerCancellationMaxRefundRateBp", 8_000);
    assertThat(
            controller
                .updateGroup("finance", new UpdateSystemParameterValuesRequest(Map.of("k", 1)))
                .getBody()
                .getData()
                .values())
        .containsEntry("buyerCancellationMaxRefundRateBp", 9_000);
  }
}
