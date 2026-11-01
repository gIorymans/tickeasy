package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChangePasswordRequest {

  private String currentPassword;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(min = 8, max = 72, message = "VALIDATION_ERROR")
  private String newPassword;
}
