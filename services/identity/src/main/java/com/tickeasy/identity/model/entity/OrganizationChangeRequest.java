package com.tickeasy.identity.model.entity;

import com.tickeasy.common.model.BaseEntity;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A change that needs platform review after the organization is active (legal data or closure). */
@Entity
@Table(name = "organization_change_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrganizationChangeRequest extends BaseEntity {

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "requested_by", nullable = false)
  private UUID requestedBy;

  @Enumerated(EnumType.STRING)
  @Column(name = "request_type", nullable = false)
  private ChangeRequestType requestType;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  @Builder.Default
  private ChangeRequestStatus status = ChangeRequestStatus.PENDING;

  /** Requested field values, or the closure reason. Sensitive values are stored encrypted. */
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "payload", nullable = false, columnDefinition = "jsonb")
  private Map<String, Object> payload;

  @Column(name = "note", columnDefinition = "text")
  private String note;

  @Column(name = "claimed_by")
  private UUID claimedBy;

  @Column(name = "claimed_at")
  private Instant claimedAt;

  @Column(name = "reviewed_by")
  private UUID reviewedBy;

  @Column(name = "reviewed_at")
  private Instant reviewedAt;

  @Version
  @Column(name = "version", nullable = false)
  private Long version;
}
