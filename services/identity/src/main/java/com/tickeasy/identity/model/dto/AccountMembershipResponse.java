package com.tickeasy.identity.model.dto;

import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AccountMembershipResponse {

  private UUID organizationId;
  private String organizationName;
  private String roleCode;
  private boolean representative;
}
