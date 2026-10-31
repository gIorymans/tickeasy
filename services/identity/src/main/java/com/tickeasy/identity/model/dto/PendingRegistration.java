package com.tickeasy.identity.model.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PendingRegistration {

  private String email;
  private String passwordHash;
  private String fullName;
  private String displayName;
  private String termsVersion;
  private String otpHash;
  private int attempts;
}
