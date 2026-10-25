package com.tickeasy.identity.model.entity;

import com.tickeasy.common.model.BaseEntity;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "organizations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Organization extends BaseEntity {

  @Column(name = "owner_account_id", nullable = false)
  private UUID ownerAccountId;

  @Column(name = "display_name", nullable = false)
  private String displayName;

  @Column(name = "logo_key")
  private String logoKey;

  @Column(name = "description")
  private String description;

  @Column(name = "org_type", nullable = false)
  @Enumerated(EnumType.STRING)
  private OrganizationType orgType;

  @Column(name = "legal_name", nullable = false)
  private String legalName;

  @Column(name = "tax_code")
  private String taxCode;

  @Column(name = "address")
  private String address;

  @Column(name = "id_card_number_enc")
  private String idCardNumberEnc;

  @Column(name = "id_card_front_key")
  private String idCardFrontKey;

  @Column(name = "id_card_back_key")
  private String idCardBackKey;

  @Column(name = "business_license_key")
  private String businessLicenseKey;

  @Column(name = "bank_name")
  private String bankName;

  @Column(name = "bank_account_no_enc")
  private String bankAccountNoEnc;

  @Column(name = "bank_account_holder")
  private String bankAccountHolder;

  /** Platform fee rate for this org in basis points; null means use platform default. */
  @Column(name = "platform_fee_rate_bp")
  private Integer platformFeeRateBp;

  @Column(name = "platform_fee_note")
  private String platformFeeNote;

  @Column(name = "platform_fee_updated_by")
  private UUID platformFeeUpdatedBy;

  @Column(name = "platform_fee_updated_at")
  private Instant platformFeeUpdatedAt;

  @Column(name = "contact_email")
  private String contactEmail;

  @Column(name = "contact_phone")
  private String contactPhone;

  @Enumerated(EnumType.STRING)
  @Column(name = "verification_status", nullable = false)
  @Builder.Default
  private VerificationStatus verificationStatus = VerificationStatus.PENDING;

  @Column(name = "verification_note")
  private String verificationNote;

  @Column(name = "verified_by")
  private UUID verifiedBy;

  @Column(name = "verified_at")
  private Instant verifiedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  @Builder.Default
  private OrganizationStatus status = OrganizationStatus.ACTIVE;
}
