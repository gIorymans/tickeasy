package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class GoogleOAuthExchangeRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  private String code;
}
