package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Signed-in platform staff member with the platform roles and permissions granted to them. */
public record PlatformStaffResponse(
    UUID accountId,
    String email,
    String displayName,
    String fullName,
    List<Role> roles,
    /** Distinct permission codes of all platform roles, sorted. */
    List<String> permissions) {

  public record Role(String code, String name, Instant assignedAt) {}
}
