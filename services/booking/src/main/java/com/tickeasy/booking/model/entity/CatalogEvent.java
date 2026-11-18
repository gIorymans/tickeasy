package com.tickeasy.booking.model.entity;

import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

/** Read model of an approved Catalog event, rebuilt from {@code EVENT_APPROVED} snapshots. */
@Entity
@Table(name = "catalog_events")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogEvent {

  /** Catalog event id. */
  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "category_id", length = 24)
  private String categoryId;

  @Column(nullable = false, length = 255)
  private String slug;

  @Column(name = "name_vi", nullable = false, length = 500)
  private String nameVi;

  @Column(name = "name_en", length = 500)
  private String nameEn;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private EventStatus status;

  @Column(name = "sale_start_at", nullable = false)
  private Instant saleStartAt;

  @Column(name = "sale_end_at", nullable = false)
  private Instant saleEndAt;

  @Column(name = "sales_paused", nullable = false)
  private boolean salesPaused;

  @Column(name = "fee_rate_bp", nullable = false)
  private int feeRateBp;

  @Enumerated(EnumType.STRING)
  @Column(name = "fee_source", length = 30)
  private FeeSource feeSource;

  @Column(nullable = false, length = 3)
  private String currency;

  /** Null keeps the platform default account limit. */
  @Column(name = "max_tickets_per_account")
  private Integer maxTicketsPerAccount;

  @Column(name = "waiting_room_enabled", nullable = false)
  private boolean waitingRoomEnabled;

  @Column(name = "recipient_identity_required", nullable = false)
  private boolean recipientIdentityRequired;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "refund_policy_snapshot", nullable = false, columnDefinition = "jsonb")
  private RefundPolicySnapshot refundPolicySnapshot;

  @Column(name = "venue_name_vi", length = 500)
  private String venueNameVi;

  @Column(name = "venue_name_en", length = 500)
  private String venueNameEn;

  @Column(name = "venue_address_vi", length = 1000)
  private String venueAddressVi;

  @Column(name = "venue_address_en", length = 1000)
  private String venueAddressEn;

  @Column(name = "city_name_vi", length = 500)
  private String cityNameVi;

  @Column(name = "city_name_en", length = 500)
  private String cityNameEn;

  @Column(name = "venue_lat")
  private Double venueLat;

  @Column(name = "venue_lng")
  private Double venueLng;

  @Column(name = "approved_at", nullable = false)
  private Instant approvedAt;

  /** Catalog revision of the applied snapshot; older snapshots are ignored. */
  @Column(name = "catalog_revision", nullable = false)
  private long catalogRevision;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
