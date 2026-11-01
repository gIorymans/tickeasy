package com.tickeasy.identity.model.dto.response;

import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProfileResponse {

  private UUID accountId;
  private String email;
  private String displayName;
  private String fullName;
  private String phone;
  private String avatarUrl;
}
