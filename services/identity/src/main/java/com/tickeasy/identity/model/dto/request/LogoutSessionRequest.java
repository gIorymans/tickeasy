package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class LogoutSessionRequest {

  @Size(min = 1, message = "VALIDATION_ERROR")
  private String refreshToken;
}
