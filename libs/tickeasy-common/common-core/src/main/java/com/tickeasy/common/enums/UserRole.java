package com.tickeasy.common.enums;

import java.util.Optional;

/**
 * Role codes carried in the {@code X-User-Role} header; they equal {@code roles.code} in Identity.
 */
public enum UserRole {
  ROLE_USER,
  ORG_MANAGER,
  EVENT_MANAGER,
  CHECKIN_STAFF,
  PLATFORM_ADMIN;

  /** Resolves a role code, ignoring codes this platform version does not know. */
  public static Optional<UserRole> fromCode(String code) {
    if (code == null) {
      return Optional.empty();
    }
    for (UserRole role : values()) {
      if (role.name().equals(code)) {
        return Optional.of(role);
      }
    }
    return Optional.empty();
  }
}
