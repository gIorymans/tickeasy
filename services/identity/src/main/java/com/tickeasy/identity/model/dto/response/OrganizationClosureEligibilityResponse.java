package com.tickeasy.identity.model.dto.response;

import java.util.List;
import lombok.Builder;
import lombok.Getter;

/** Result of checking organization closure eligibility conditions. */
@Getter
@Builder
public class OrganizationClosureEligibilityResponse {

  private boolean eligible;
  private List<OrganizationClosureEligibilityReason> reasons;
}
