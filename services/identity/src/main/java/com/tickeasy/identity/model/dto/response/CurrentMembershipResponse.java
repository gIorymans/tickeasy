package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CurrentMembershipResponse {

  private UUID membershipId;
  private UUID organizationId;
  private String organizationName;
  private String organizationStatus;
  private String roleCode;
  private String roleName;

  @JsonProperty("isRepresentative")
  private boolean isRepresentative;

  private List<String> permissions;
  private Instant joinedAt;
}
