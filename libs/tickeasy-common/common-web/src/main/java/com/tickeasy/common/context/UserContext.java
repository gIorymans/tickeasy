package com.tickeasy.common.context;

import java.util.List;
import java.util.UUID;

/** Caller identity forwarded by the API Gateway through the {@code X-User-*} headers. */
public class UserContext {
  private final UUID userId;
  private final List<String> roles;
  private final UUID organizationId;

  public UserContext(UUID userId, List<String> roles) {
    this(userId, roles, null);
  }

  public UserContext(UUID userId, List<String> roles, UUID organizationId) {
    this.userId = userId;
    this.roles = roles;
    this.organizationId = organizationId;
  }

  public UUID getUserId() {
    return userId;
  }

  public List<String> getRoles() {
    return roles;
  }

  /** Active organization of the caller; null when the account belongs to none. */
  public UUID getOrganizationId() {
    return organizationId;
  }
}
