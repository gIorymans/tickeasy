package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import java.util.UUID;

public interface OrganizationService {

  CurrentOrganizationResponse getCurrentOrganization(UUID accountId);

  CurrentOrganizationResponse updateCurrentOrganization(
      UUID accountId, UpdateOrganizationProfileRequest request);
}
