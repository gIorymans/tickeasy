package com.tickeasy.ticketing.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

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
