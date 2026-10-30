package com.tickeasy.common.interceptor;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class HeaderAuthInterceptor implements HandlerInterceptor {

  private static final String USER_ID_HEADER = "X-User-Id";
  private static final String USER_ROLE_HEADER = "X-User-Role";
  private static final String ORGANIZATION_ID_HEADER = "X-Organization-Id";

  @Override
  public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
      throws Exception {
    String userIdStr = request.getHeader(USER_ID_HEADER);
    String role = request.getHeader(USER_ROLE_HEADER);

    if (StringUtils.hasText(userIdStr)) {
      List<String> roles = StringUtils.hasText(role) ? List.of(role.trim()) : List.of();
      UserContextHolder.set(
          new UserContext(
              parse(userIdStr), roles, parse(request.getHeader(ORGANIZATION_ID_HEADER))));
    }

    return true;
  }

  @Override
  public void afterCompletion(
      HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex)
      throws Exception {
    UserContextHolder.clear();
  }

  /** The gateway sets these headers from a verified JWT; anything unreadable means no identity. */
  private UUID parse(String value) {
    if (!StringUtils.hasText(value)) {
      return null;
    }
    try {
      return UUID.fromString(value.trim());
    } catch (IllegalArgumentException exception) {
      throw new UnauthorizedException("Malformed identity header");
    }
  }
}
