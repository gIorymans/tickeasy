package com.tickeasy.analytics.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "settlement_holds",
    uniqueConstraints = @UniqueConstraint(columnNames = {"reason_type", "reference_id"}))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementHold {
  public enum ReasonType {
    REFUND_REQUEST,
    MANUAL_REVIEW,
    DISPUTE,
    BANK_ACCOUNT_CHANGE
  }

  public enum Status {
    ACTIVE,
    RELEASED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false)
  private UUID settlementId;

  @Enumerated(EnumType.STRING)
  @Column(name = "reason_type", nullable = false, length = 50)
  private ReasonType reasonType;

  @Column(name = "reference_id", nullable = false)
  private UUID referenceId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private Status status;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "released_at")
  private Instant releasedAt;

  @Column(name = "note", length = 500)
  private String note;

  @Column(name = "created_by")
  private UUID createdBy;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
