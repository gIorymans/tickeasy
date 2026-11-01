package com.tickeasy.common.annotation;

import com.tickeasy.common.enums.UserRole;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Coarse gate on the role carried by the access token. The token can be stale, so endpoints that
 * must act on the current membership still verify it with Identity.
 */
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface RequireRole {
  /** Any one of these roles grants access. */
  UserRole[] value();
}
