package com.tickeasy.common.context;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.UnauthorizedException;

/**
 * Request-scoped caller identity. Read it in controllers only and pass plain values to services, so
 * services stay independent of the web layer.
 */
public class UserContextHolder {
  private static final ThreadLocal<UserContext> userContext = new ThreadLocal<>();

  public static void set(UserContext context) {
    userContext.set(context);
  }

  public static UserContext get() {
    return userContext.get();
  }

  /**
   * Returns the authenticated caller.
   *
   * @throws UnauthorizedException if the gateway forwarded no identity
   */
  public static UserContext require() {
    UserContext context = userContext.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException("User is not authenticated (Missing Auth Headers)");
    }
    return context;
  }

  /**
   * Returns the authenticated caller together with the active organization.
   *
   * @throws UnauthorizedException if the gateway forwarded no identity
   * @throws BusinessException with {@link ErrorCode#ORGANIZATION_REQUIRED} if there is none
   */
  public static UserContext requireOrganization() {
    UserContext context = require();
    if (context.getOrganizationId() == null) {
      throw new BusinessException(ErrorCode.ORGANIZATION_REQUIRED);
    }
    return context;
  }

  public static void clear() {
    userContext.remove();
  }
}
