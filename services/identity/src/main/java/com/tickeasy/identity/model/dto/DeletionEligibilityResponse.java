package com.tickeasy.identity.model.dto;

import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class DeletionEligibilityResponse {

  private boolean eligible;
  private List<DeletionEligibilityReason> reasons;
}
