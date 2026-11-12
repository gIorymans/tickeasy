package com.tickeasy.identity.model.entity;

import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Append-only record of one platform staff action; rows are never updated or deleted. */
@Entity
@Table(name = "admin_audit_logs")
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AdminAuditLog {

  @Id
  @Column(name = "id", updatable = false, nullable = false)
  private UUID id;

  /** Null for actions the system performs on its own. */
  @Column(name = "actor_account_id", updatable = false)
  private UUID actorAccountId;

  @Enumerated(EnumType.STRING)
  @Column(name = "action", nullable = false, updatable = false)
  private AdminAuditAction action;

  @Enumerated(EnumType.STRING)
  @Column(name = "target_type", nullable = false, updatable = false)
  private AdminAuditTargetType targetType;

  @Column(name = "target_id", nullable = false, updatable = false)
  private String targetId;

  @Column(name = "note", columnDefinition = "text", updatable = false)
  private String note;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "metadata", columnDefinition = "jsonb", updatable = false)
  private Map<String, Object> metadata;

  @Column(name = "occurred_at", nullable = false, updatable = false)
  private Instant occurredAt;
}
