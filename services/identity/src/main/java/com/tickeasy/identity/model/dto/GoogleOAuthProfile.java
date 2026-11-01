package com.tickeasy.identity.model.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GoogleOAuthProfile {

  private String googleId;
  private String email;
  private String fullName;
  private String avatarUrl;
}
