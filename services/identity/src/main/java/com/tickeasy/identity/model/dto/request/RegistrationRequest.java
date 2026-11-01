package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RegistrationRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  @Email(message = "VALIDATION_ERROR")
  private String email;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(min = 8, message = "VALIDATION_ERROR")
  private String password;

  private String fullName;

  private String displayName;

  @NotNull(message = "AUTH_TERMS_NOT_ACCEPTED")
  private Boolean termsAccepted;

  private String termsVersion;
}
