package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(
    name = "settlement_payouts",
    uniqueConstraints = @UniqueConstraint(columnNames = "bank_trans_ref"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementPayout {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false)
  private UUID settlementId;

  @Column(nullable = false)
  private long amount;

  @Column(length = 10)
  private String currency;

  @Column(name = "bank_code", length = 50)
  private String bankCode;

  @Column(name = "bank_account_no_enc", length = 255)
  private String bankAccountNoEnc;

  @Column(name = "bank_account_holder", length = 255)
  private String bankAccountHolder;

  @Column(name = "bank_trans_ref", nullable = false, length = 100)
  private String bankTransRef;

  @Column(name = "proof_file_key", length = 255)
  private String proofFileKey;

  @Column(name = "paid_at", nullable = false)
  private Instant paidAt;

  @Column(name = "recorded_by", nullable = false)
  private UUID recordedBy;

  @Column(name = "recorded_at")
  private Instant recordedAt;

  @Column(columnDefinition = "text")
  private String note;

  @PrePersist
  void onCreate() {
    if (recordedAt == null) recordedAt = Instant.now();
  }
}
