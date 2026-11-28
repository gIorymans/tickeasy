package com.tickeasy.booking.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.idempotency.Idempotent;
import java.lang.reflect.Method;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class AdminRefundBatchControllerSecurityTest {

  private final RequireRoleAspect roleAspect = new RequireRoleAspect();

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  void adminEndpointsRequirePlatformAdminRoleAndRetryIsIdempotent() throws Exception {
    Method getMethod = AdminRefundBatchController.class.getMethod("getRefundBatch", String.class);
    Method retryMethod =
        AdminRefundBatchController.class.getMethod("retryItem", String.class, String.class);

    RequireRole getRole = getMethod.getAnnotation(RequireRole.class);
    RequireRole retryRole = retryMethod.getAnnotation(RequireRole.class);
    Idempotent retryIdempotent = retryMethod.getAnnotation(Idempotent.class);

    assertThat(getRole).isNotNull();
    assertThat(getRole.value()).containsExactly(UserRole.PLATFORM_ADMIN);
    assertThat(retryRole).isNotNull();
    assertThat(retryRole.value()).containsExactly(UserRole.PLATFORM_ADMIN);
    assertThat(retryIdempotent).isNotNull();

    UserContextHolder.set(new UserContext(UUID.randomUUID(), List.of(UserRole.ROLE_USER.name())));
    assertThatThrownBy(() -> roleAspect.checkRole(getRole)).isInstanceOf(ForbiddenException.class);
    assertThatThrownBy(() -> roleAspect.checkRole(retryRole))
        .isInstanceOf(ForbiddenException.class);

    UserContextHolder.set(
        new UserContext(UUID.randomUUID(), List.of(UserRole.PLATFORM_ADMIN.name())));
    roleAspect.checkRole(getRole);
    roleAspect.checkRole(retryRole);
  }
}
