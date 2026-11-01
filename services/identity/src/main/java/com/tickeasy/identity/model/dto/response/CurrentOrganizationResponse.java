package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CurrentOrganizationResponse {

  private UUID id;
  private String displayName;
  private String logoKey;
  private String logoUrl;
  private String description;
  private OrganizationType orgType;
  private String contactEmail;
  private String contactPhone;
  private OrganizationStatus status;
  private VerificationStatus verificationStatus;
  private Instant createdAt;
}
