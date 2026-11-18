package com.tickeasy.identity.model.dto.request;

import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;

/** Optional filters of the audit log; every filter left out matches all entries. */
public record AdminAuditLogQuery(
    AdminAuditTargetType targetType,
    @Size(max = 100, message = "ADMIN_AUDIT_LOG_TARGET_ID_INVALID") String targetId,
    UUID actorAccountId,
    AdminAuditAction action,
    /** Inclusive lower bound of {@code occurredAt}, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
    /** Exclusive upper bound of {@code occurredAt}, ISO 8601. */
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {}
