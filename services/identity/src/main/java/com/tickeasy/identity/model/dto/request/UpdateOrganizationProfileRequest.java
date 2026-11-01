package com.tickeasy.identity.model.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * A partial update for organization display and contact information. Preserves the difference
 * between absent and explicitly provided fields.
 */
public class UpdateOrganizationProfileRequest {

  @Size(min = 1, max = 100, message = "VALIDATION_ERROR")
  private String displayName;

  @Size(max = 255, message = "VALIDATION_ERROR")
  private String logoKey;

  @Size(max = 1000, message = "VALIDATION_ERROR")
  private String description;

  @Email(message = "VALIDATION_ERROR")
  @Size(max = 254, message = "VALIDATION_ERROR")
  private String contactEmail;

  @Pattern(regexp = "^(0|\\+84)[35789][0-9]{8}$", message = "VALIDATION_ERROR")
  private String contactPhone;

  private boolean displayNamePresent;
  private boolean logoKeyPresent;
  private boolean descriptionPresent;
  private boolean contactEmailPresent;
  private boolean contactPhonePresent;

  public String getDisplayName() {
    return displayName;
  }

  public void setDisplayName(String displayName) {
    this.displayName = displayName;
    this.displayNamePresent = true;
  }

  public String getLogoKey() {
    return logoKey;
  }

  public void setLogoKey(String logoKey) {
    this.logoKey = logoKey;
    this.logoKeyPresent = true;
  }

  public String getDescription() {
    return description;
  }

  public void setDescription(String description) {
    this.description = description;
    this.descriptionPresent = true;
  }

  public String getContactEmail() {
    return contactEmail;
  }

  public void setContactEmail(String contactEmail) {
    this.contactEmail = contactEmail;
    this.contactEmailPresent = true;
  }

  public String getContactPhone() {
    return contactPhone;
  }

  public void setContactPhone(String contactPhone) {
    this.contactPhone = contactPhone;
    this.contactPhonePresent = true;
  }

  public boolean isDisplayNamePresent() {
    return displayNamePresent;
  }

  public boolean isLogoKeyPresent() {
    return logoKeyPresent;
  }

  public boolean isDescriptionPresent() {
    return descriptionPresent;
  }

  public boolean isContactEmailPresent() {
    return contactEmailPresent;
  }

  public boolean isContactPhonePresent() {
    return contactPhonePresent;
  }

  /** Rejects unexpected fields to ensure client requests strictly conform to schema. */
  @JsonAnySetter
  public void rejectUnknownField(String fieldName, Object value) {
    throw new BusinessException(ErrorCode.VALIDATION_ERROR);
  }
}
