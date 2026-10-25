package com.tickeasy.ticketing.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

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

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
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
