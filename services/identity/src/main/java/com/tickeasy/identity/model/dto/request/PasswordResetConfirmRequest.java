package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PasswordResetConfirmRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  @Email(message = "VALIDATION_ERROR")
  private String email;

  @NotBlank(message = "VALIDATION_ERROR")
  @Pattern(regexp = "\\d{6}", message = "VALIDATION_ERROR")
  private String otp;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(min = 8, message = "VALIDATION_ERROR")
  private String newPassword;
}
