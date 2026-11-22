package com.tickeasy.identity.model.entity;

import com.tickeasy.identity.model.enums.OrganizationSuspensionStatus;
import com.tickeasy.identity.model.enums.SagaStepStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One suspension of an organization and the state of its saga: the request to pause sales and,
 * after reactivation, the request to resume only what this suspension paused.
 */
@Entity
@Table(name = "organization_suspensions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrganizationSuspension {

  @Id
  @Column(name = "id", updatable = false, nullable = false)
  private UUID id;

  @Column(name = "org_id", nullable = false, updatable = false)
  private UUID orgId;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  private OrganizationSuspensionStatus status;

  @Column(name = "reason", columnDefinition = "text", nullable = false, updatable = false)
  private String reason;

  @Column(name = "suspended_by", nullable = false, updatable = false)
  private UUID suspendedBy;

  @Column(name = "suspended_at", nullable = false, updatable = false)
  private Instant suspendedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "sales_pause_status", nullable = false)
  private SagaStepStatus salesPauseStatus;

  @Column(name = "sales_paused_event_count")
  private Integer salesPausedEventCount;

  @Column(name = "sales_paused_at")
  private Instant salesPausedAt;

  @Column(name = "lifted_reason", columnDefinition = "text")
  private String liftedReason;

  @Column(name = "lifted_by")
  private UUID liftedBy;

  @Column(name = "lifted_at")
  private Instant liftedAt;

  /** Null while the suspension is in force. */
  @Enumerated(EnumType.STRING)
  @Column(name = "sales_resume_status")
  private SagaStepStatus salesResumeStatus;

  @Column(name = "sales_resumed_event_count")
  private Integer salesResumedEventCount;

  @Column(name = "sales_resumed_at")
  private Instant salesResumedAt;
}
