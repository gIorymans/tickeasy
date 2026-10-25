package com.tickeasy.notification.model.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "notifications")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Notification {
  public enum ReferenceType {
    ORDER,
    TICKET,
    EVENT,
    SETTLEMENT
  }

  public enum Status {
    PENDING,
    PROCESSING,
    SENT,
    FAILED,
    CANCELLED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "campaign_id")
  private UUID campaignId;

  @Column(name = "template_code", length = 100)
  private String templateCode;

  @Column(name = "recipient_account_id")
  private UUID recipientAccountId;

  @Column(name = "recipient_address_enc", nullable = false, length = 255)
  private String recipientAddressEnc;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private NotificationTemplate.Channel channel;

  @Column(name = "event_type", length = 100)
  private String eventType;

  @Enumerated(EnumType.STRING)
  @Column(name = "ref_type", length = 50)
  private ReferenceType refType;

  @Column(name = "ref_id")
  private UUID refId;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(columnDefinition = "jsonb")
  private JsonNode params;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "attempt_count", nullable = false)
  private int attemptCount;

  @Builder.Default
  @Column(name = "max_attempts", nullable = false)
  private int maxAttempts = 3;

  @Column(name = "next_retry_at")
  private Instant nextRetryAt;

  @Column(name = "sent_at")
  private Instant sentAt;

  @Column(name = "provider_message_id", length = 100)
  private String providerMessageId;

  @Column(name = "last_error", columnDefinition = "text")
  private String lastError;

  @Column(name = "created_at")
  private Instant createdAt;

  @Column(name = "updated_at")
  private Instant updatedAt;

  @PrePersist
  void onCreate() {
    Instant n = Instant.now();
    if (createdAt == null) createdAt = n;
    if (updatedAt == null) updatedAt = n;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }
}
