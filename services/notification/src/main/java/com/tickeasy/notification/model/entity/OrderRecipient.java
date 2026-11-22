package com.tickeasy.notification.model.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Notification-side snapshot of a paid order: the ticket recipient, the event and session it
 * belongs to and the issued tickets. Built from ORDER_PAID, TICKETS_ISSUED and ORDER_CANCELLED; it
 * is the audience of event broadcasts and the source of the resent ticket email.
 */
@Entity
@Table(name = "order_recipients")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderRecipient {
  public static final String STATUS_PAID = "PAID";
  public static final String STATUS_CANCELLED = "CANCELLED";

  @Id
  @Column(name = "order_id", nullable = false, updatable = false)
  private UUID orderId;

  /** Null until ORDER_PAID is applied; TICKETS_ISSUED does not carry the organization. */
  @Column(name = "org_id")
  private UUID orgId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "buyer_account_id", nullable = false)
  private UUID buyerAccountId;

  @Column(name = "event_name", length = 255)
  private String eventName;

  @Column(name = "session_start_at")
  private Instant sessionStartAt;

  @Column(name = "contact_name", length = 255)
  private String contactName;

  @Column(name = "contact_email", length = 255)
  private String contactEmail;

  @Column(name = "contact_phone", length = 50)
  private String contactPhone;

  @Column(nullable = false, length = 30)
  private String status;

  @Column(name = "paid_at")
  private Instant paidAt;

  /** Array of {ticketId, orderItemId, ticketTypeName, seatLabel} from TICKETS_ISSUED. */
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(columnDefinition = "jsonb")
  private JsonNode tickets;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @PrePersist
  void onCreate() {
    Instant now = Instant.now();
    if (createdAt == null) createdAt = now;
    if (updatedAt == null) updatedAt = now;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }
}
