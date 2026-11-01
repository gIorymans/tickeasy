package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ConfirmStepUpVerificationRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  @Pattern(regexp = "\\d{6}", message = "VALIDATION_ERROR")
  private String otp;
}
