package com.tickeasy.identity.model.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * A partial account update that preserves the difference between absent and explicit null fields.
 */
public class UpdateAccountRequest {

  @Size(min = 1, max = 100, message = "VALIDATION_ERROR")
  private String displayName;

  @Size(min = 1, max = 150, message = "VALIDATION_ERROR")
  private String fullName;

  @Pattern(regexp = "^(0|\\+84)[35789][0-9]{8}$", message = "VALIDATION_ERROR")
  private String phone;

  private boolean displayNamePresent;
  private boolean fullNamePresent;
  private boolean phonePresent;

  public String getDisplayName() {
    return displayName;
  }

  public void setDisplayName(String displayName) {
    this.displayName = displayName;
    this.displayNamePresent = true;
  }

  public String getFullName() {
    return fullName;
  }

  public void setFullName(String fullName) {
    this.fullName = fullName;
    this.fullNamePresent = true;
  }

  public String getPhone() {
    return phone;
  }

  public void setPhone(String phone) {
    this.phone = phone;
    this.phonePresent = true;
  }

  public boolean isDisplayNamePresent() {
    return displayNamePresent;
  }

  public boolean isFullNamePresent() {
    return fullNamePresent;
  }

  public boolean isPhonePresent() {
    return phonePresent;
  }

  /** Rejects fields such as email instead of silently ignoring unsupported account changes. */
  @JsonAnySetter
  public void rejectUnknownField(String fieldName, Object value) {
    throw new BusinessException(ErrorCode.VALIDATION_ERROR);
  }
}
