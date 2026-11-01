package com.tickeasy.identity.model.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RegistrationResponse {

  private String email;
  private boolean verificationRequired;
  private int expiresInSeconds;
}
