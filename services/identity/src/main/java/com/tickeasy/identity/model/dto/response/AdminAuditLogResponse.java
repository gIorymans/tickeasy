package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** One audit entry; {@code actor} is null for actions the system performed on its own. */
public record AdminAuditLogResponse(
    UUID id,
    Instant occurredAt,
    Actor actor,
    AdminAuditAction action,
    AdminAuditTargetType targetType,
    String targetId,
    String note,
    Map<String, Object> metadata) {

  /**
   * @param name display name, full name or email, whichever is set first
   */
  public record Actor(UUID accountId, String name) {}
}
