package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SendEmailVerificationRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  @Email(message = "VALIDATION_ERROR")
  private String email;

  @Builder.Default private String purpose = "REGISTRATION";
}
