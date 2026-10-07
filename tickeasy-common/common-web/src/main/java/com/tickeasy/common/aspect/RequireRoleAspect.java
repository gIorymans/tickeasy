package com.tickeasy.common.aspect;

import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.UnauthorizedException;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Aspect
@Component
public class RequireRoleAspect {

    @Before("@annotation(requireRole)")
    public void checkRole(JoinPoint joinPoint, RequireRole requireRole) {
        UserContext context = UserContextHolder.get();
        
        if (context == null || context.getUserId() == null) {
            throw new UnauthorizedException("User is not authenticated (Missing Auth Headers)");
        }

        List<String> userRoles = context.getRoles();
        String[] requiredRoles = requireRole.value();
        
        boolean hasRole = Arrays.stream(requiredRoles)
                .anyMatch(userRoles::contains);

        if (!hasRole) {
            throw new ForbiddenException("User does not have the required role(s): " + Arrays.toString(requiredRoles));
        }
    }
}
