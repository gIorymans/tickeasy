package com.tickeasy.common.interceptor;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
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

  @Override
  public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
      throws Exception {
    String userIdStr = request.getHeader(USER_ID_HEADER);
    String role = request.getHeader(USER_ROLE_HEADER);

    if (StringUtils.hasText(userIdStr)) {
      UUID userId = UUID.fromString(userIdStr);
      List<String> roles = List.of();

      if (StringUtils.hasText(role)) {
        roles = List.of(role.trim());
      }

      UserContextHolder.set(new UserContext(userId, roles));
    }

    return true;
  }

  @Override
  public void afterCompletion(
      HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex)
      throws Exception {
    UserContextHolder.clear();
  }
}
