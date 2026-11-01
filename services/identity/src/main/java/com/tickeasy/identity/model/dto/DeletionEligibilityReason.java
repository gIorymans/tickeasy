package com.tickeasy.identity.model.dto;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class DeletionEligibilityReason {

  private String code;
  private String message;
}
