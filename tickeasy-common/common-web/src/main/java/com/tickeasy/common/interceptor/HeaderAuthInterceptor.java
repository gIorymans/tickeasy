package com.tickeasy.common.interceptor;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
public class HeaderAuthInterceptor implements HandlerInterceptor {
    
    private static final String USER_ID_HEADER = "X-User-Id";
    private static final String USER_ROLES_HEADER = "X-User-Roles";

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String userIdStr = request.getHeader(USER_ID_HEADER);
        String rolesStr = request.getHeader(USER_ROLES_HEADER);

        if (StringUtils.hasText(userIdStr)) {
            UUID userId = UUID.fromString(userIdStr);
            List<String> roles = List.of();
            
            if (StringUtils.hasText(rolesStr)) {
                roles = Arrays.stream(rolesStr.split(","))
                        .filter(StringUtils::hasText)
                        .collect(Collectors.toList());
            }
            
            UserContextHolder.set(new UserContext(userId, roles));
        }

        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) throws Exception {
        UserContextHolder.clear();
    }
}
