package com.tickeasy.identity.model.entity;

import com.tickeasy.common.model.BaseEntity;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import com.tickeasy.identity.model.enums.VerificationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * An organization. The same row stores the organizer application from the first DRAFT until it is
 * APPROVED, so most profile columns are nullable until the application is submitted.
 */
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

  @Column(name = "display_name")
  private String displayName;

  @Column(name = "logo_key")
  private String logoKey;

  @Column(name = "description", columnDefinition = "text")
  private String description;

  @Column(name = "org_type")
  @Enumerated(EnumType.STRING)
  private OrganizationType orgType;

  @Column(name = "legal_name")
  private String legalName;

  @Column(name = "tax_code")
  private String taxCode;

  @Column(name = "address")
  private String address;

  @Column(name = "city_code")
  private String cityCode;

  @Column(name = "legal_representative_name")
  private String legalRepresentativeName;

  /** AES-256-GCM encrypted national id number. */
  @Column(name = "id_card_number_enc")
  private String idCardNumberEnc;

  @Column(name = "id_card_front_key")
  private String idCardFrontKey;

  @Column(name = "id_card_back_key")
  private String idCardBackKey;

  @Column(name = "business_license_key")
  private String businessLicenseKey;

  @Column(name = "bank_code")
  private String bankCode;

  @Column(name = "bank_name")
  private String bankName;

  /** AES-256-GCM encrypted bank account number. */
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

  @Column(name = "contract_version")
  private String contractVersion;

  @Column(name = "contract_accepted_at")
  private Instant contractAcceptedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "verification_status", nullable = false)
  @Builder.Default
  private VerificationStatus verificationStatus = VerificationStatus.DRAFT;

  /** Note of the latest review decision: what to supplement, or why the application failed. */
  @Column(name = "verification_note", columnDefinition = "text")
  private String verificationNote;

  @Enumerated(EnumType.STRING)
  @Column(name = "rejection_reason")
  private OrganizerApplicationRejectionReason rejectionReason;

  /** Field names the owner may edit while the application is in NEED_INFO. */
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "supplement_fields", columnDefinition = "jsonb")
  private List<String> supplementFields;

  @Column(name = "supplement_deadline_at")
  private Instant supplementDeadlineAt;

  /** When the deadline reminder was sent for the current supplement request; null until then. */
  @Column(name = "supplement_reminded_at")
  private Instant supplementRemindedAt;

  @Column(name = "submitted_at")
  private Instant submittedAt;

  @Column(name = "claimed_by")
  private UUID claimedBy;

  @Column(name = "claimed_at")
  private Instant claimedAt;

  /**
   * Staff member who made the latest review decision (approve, supplement request or reject), kept
   * after the claim is cleared so a resubmission can go back to the same reviewer.
   */
  @Column(name = "verified_by")
  private UUID verifiedBy;

  @Column(name = "verified_at")
  private Instant verifiedAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  @Builder.Default
  private OrganizationStatus status = OrganizationStatus.INACTIVE;

  @Version
  @Column(name = "version", nullable = false)
  private Long version;
}
