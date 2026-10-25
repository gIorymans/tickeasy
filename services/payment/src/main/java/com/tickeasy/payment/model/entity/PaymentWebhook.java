package com.tickeasy.payment.model.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "payment_webhooks")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentWebhook {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "transaction_id")
  private UUID transactionId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private PaymentMethod.Provider provider;

  @Column(name = "provider_event_id", length = 100)
  private String providerEventId;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "raw_payload", nullable = false, columnDefinition = "jsonb")
  private JsonNode rawPayload;

  @Column(name = "signature_valid", nullable = false)
  private boolean signatureValid;

  private Boolean processed;

  @Column(name = "received_at")
  private Instant receivedAt;

  @PrePersist
  void onCreate() {
    if (receivedAt == null) receivedAt = Instant.now();
  }
}
