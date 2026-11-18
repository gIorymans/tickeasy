package com.tickeasy.booking.model.entity;

import com.tickeasy.booking.model.value.GroupDiscountSnapshot;
import com.tickeasy.booking.model.value.PriceTierSnapshot;
import com.tickeasy.common.enums.SeatType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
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

/** Read model of a Catalog ticket type; its quantity is the stock of every session. */
@Entity
@Table(name = "catalog_ticket_types")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogTicketType {

  /** Catalog ticket type id. */
  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "name_vi", nullable = false, length = 500)
  private String nameVi;

  @Column(name = "name_en", length = 500)
  private String nameEn;

  @Enumerated(EnumType.STRING)
  @Column(name = "seat_type", nullable = false, length = 20)
  private SeatType seatType;

  /** List price in VND. */
  @Column(nullable = false)
  private long price;

  /** Tickets issued per session. */
  @Column(name = "total_quantity", nullable = false)
  private int totalQuantity;

  @Column(name = "max_per_order", nullable = false)
  private int maxPerOrder;

  @Column(name = "sale_start_at", nullable = false)
  private Instant saleStartAt;

  @Column(name = "sale_end_at", nullable = false)
  private Instant saleEndAt;

  @Builder.Default
  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "zone_ids", nullable = false, columnDefinition = "varchar(100)[]")
  private List<String> zoneIds = new ArrayList<>();

  @Builder.Default
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "price_tiers", nullable = false, columnDefinition = "jsonb")
  private List<PriceTierSnapshot> priceTiers = new ArrayList<>();

  @Builder.Default
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "group_discounts", nullable = false, columnDefinition = "jsonb")
  private List<GroupDiscountSnapshot> groupDiscounts = new ArrayList<>();

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
