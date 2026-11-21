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
@Table(name = "tickets")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Ticket {
  public enum Status {
    VALID,
    CANCELLATION_PENDING,
    CHECKED_IN,
    VOIDED
  }

  /** Assigned at issuance, before insert, because qr_secret_hash is derived from it. */
  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "order_item_id", nullable = false)
  private UUID orderItemId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "ticket_class_name", length = 100)
  private String ticketClassName;

  @Column(name = "seat_label", length = 50)
  private String seatLabel;

  @Column(name = "customer_name", length = 255)
  private String customerName;

  @Column(name = "customer_phone", nullable = false, length = 50)
  private String customerPhone;

  @Column(name = "customer_email", length = 255)
  private String customerEmail;

  @Column(name = "qr_secret_hash", nullable = false, length = 255)
  private String qrSecretHash;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "issued_at")
  private Instant issuedAt;

  @Column(name = "checked_in_at")
  private Instant checkedInAt;

  @PrePersist
  void onCreate() {
    if (issuedAt == null) issuedAt = Instant.now();
  }
}
