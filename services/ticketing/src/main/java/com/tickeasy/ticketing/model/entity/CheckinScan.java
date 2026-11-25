package com.tickeasy.ticketing.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "checkin_scans")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CheckinScan {
  public enum Method {
    QR_SCAN,
    MANUAL
  }

  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "ticket_id", nullable = false)
  private UUID ticketId;

  @Column(name = "staff_account_id", nullable = false)
  private UUID staffAccountId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private Method method;

  @Column(name = "scanned_at", nullable = false)
  private Instant scannedAt;

  @Column(nullable = false, length = 50)
  private String result;

  @Column(name = "sync_batch_id", length = 100)
  private String syncBatchId;

  @Column(name = "created_at")
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
