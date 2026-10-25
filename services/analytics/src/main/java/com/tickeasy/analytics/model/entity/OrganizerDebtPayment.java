package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(
    name = "organizer_debt_payments",
    uniqueConstraints = @UniqueConstraint(columnNames = "bank_trans_ref"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrganizerDebtPayment {
  public enum Status {
    PENDING_VERIFICATION,
    VERIFIED,
    REJECTED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "debt_id", nullable = false)
  private UUID debtId;

  @Column(nullable = false)
  private long amount;

  @Column(length = 10)
  private String currency;

  @Column(name = "bank_trans_ref", nullable = false, length = 100)
  private String bankTransRef;

  @Column(name = "proof_file_key", nullable = false, length = 255)
  private String proofFileKey;

  @Column(name = "paid_at", nullable = false)
  private Instant paidAt;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "submitted_by", nullable = false)
  private UUID submittedBy;

  @Column(name = "verified_by")
  private UUID verifiedBy;

  @Column(name = "verified_at")
  private Instant verifiedAt;

  @Column(name = "rejected_reason", length = 255)
  private String rejectedReason;

  @Column(name = "recorded_at")
  private Instant recordedAt;

  @Column(columnDefinition = "text")
  private String note;

  @PrePersist
  void onCreate() {
    if (recordedAt == null) recordedAt = Instant.now();
  }
}
