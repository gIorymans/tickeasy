package com.tickeasy.identity.model.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.enums.OrganizationType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** Editable fields of an organizer application draft or supplement response. */
@Getter
@Setter
public class OrganizerApplicationRequest {

  @Size(min = 1, max = 100, message = "VALIDATION_ERROR")
  private String displayName;

  private OrganizationType orgType;

  @Size(max = 1000, message = "VALIDATION_ERROR")
  private String description;

  @Size(min = 1, max = 200, message = "VALIDATION_ERROR")
  private String legalName;

  @Pattern(regexp = "^(\\d{10}(-\\d{3})?|\\d{12})$", message = "VALIDATION_ERROR")
  private String taxCode;

  @Size(min = 1, max = 200, message = "VALIDATION_ERROR")
  private String address;

  @Size(min = 1, max = 50, message = "VALIDATION_ERROR")
  private String cityCode;

  @Size(min = 1, max = 200, message = "VALIDATION_ERROR")
  private String legalRepresentativeName;

  @Pattern(regexp = "^\\d{12}$", message = "VALIDATION_ERROR")
  private String idCardNumber;

  @Size(min = 1, max = 50, message = "VALIDATION_ERROR")
  private String bankCode;

  @Size(min = 1, max = 200, message = "VALIDATION_ERROR")
  private String bankName;

  @Pattern(regexp = "^\\d{6,20}$", message = "VALIDATION_ERROR")
  private String bankAccountNo;

  @Size(min = 1, max = 200, message = "VALIDATION_ERROR")
  private String bankAccountHolder;

  @Email(message = "VALIDATION_ERROR")
  @Size(max = 254, message = "VALIDATION_ERROR")
  private String contactEmail;

  @Pattern(regexp = "^0\\d{9}$", message = "VALIDATION_ERROR")
  private String contactPhone;

  /** Rejects unsupported fields instead of silently accepting an unusable draft payload. */
  @JsonAnySetter
  public void rejectUnknownField(String fieldName, Object value) {
    throw new BusinessException(ErrorCode.VALIDATION_ERROR);
  }
}
