package com.tickeasy.payment.model.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "payment_methods")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentMethod {
  public enum Provider {
    VNPAY,
    MOMO,
    ZALOPAY,
    FAKE_PROVIDER
  }

  @Id
  @Column(nullable = false, length = 50)
  private String code;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Provider provider;

  @Column(name = "display_name", nullable = false, length = 100)
  private String displayName;

  @Column(name = "icon_url", length = 255)
  private String iconUrl;

  @Column(name = "display_order")
  private Integer displayOrder;

  @Column(name = "is_active")
  private Boolean active;
}
