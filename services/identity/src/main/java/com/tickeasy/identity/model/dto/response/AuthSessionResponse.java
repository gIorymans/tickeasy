package com.tickeasy.identity.model.dto.response;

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
public class AuthSessionResponse {

  private String accessToken;
  private String refreshToken;
  private String tokenType;
  private long expiresIn;
  private AccountInfo account;

  @Data
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  public static class AccountInfo {
    private UUID id;
    private String email;
    private String displayName;
    private List<String> roles;
    private UUID organizationId;
  }
}
