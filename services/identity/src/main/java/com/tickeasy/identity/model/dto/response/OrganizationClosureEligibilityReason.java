package com.tickeasy.identity.model.dto.response;

import lombok.Builder;
import lombok.Getter;

/** Reason describing why an organization cannot be closed yet. */
@Getter
@Builder
public class OrganizationClosureEligibilityReason {

  private String code;
  private String message;

  public static OrganizationClosureEligibilityReason of(String code, String message) {
    return OrganizationClosureEligibilityReason.builder().code(code).message(message).build();
  }
}
