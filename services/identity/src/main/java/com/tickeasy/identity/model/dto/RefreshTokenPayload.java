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
public class RefreshTokenPayload {

  private UUID accountId;
  private String email;
  private String jti;
  private String issuedAt;
}
