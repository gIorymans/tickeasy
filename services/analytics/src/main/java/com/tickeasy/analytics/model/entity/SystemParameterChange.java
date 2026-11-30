package com.tickeasy.analytics.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "system_parameter_changes")
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SystemParameterChange {

  @Id
  @Column(name = "id", nullable = false, updatable = false)
  private UUID id;

  @Column(name = "param_group", nullable = false, updatable = false)
  private String parameterGroup;

  @Column(name = "param_key", nullable = false, updatable = false)
  private String parameterKey;

  @Column(name = "previous_value", updatable = false)
  private Integer previousValue;

  @Column(name = "new_value", nullable = false, updatable = false)
  private Integer newValue;

  @Column(name = "actor_account_id", updatable = false)
  private UUID actorAccountId;

  @Column(name = "occurred_at", nullable = false, updatable = false)
  private Instant occurredAt;
}
