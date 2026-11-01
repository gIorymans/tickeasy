package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateSessionRequest {

  @NotBlank(message = "VALIDATION_ERROR")
  @Email(message = "VALIDATION_ERROR")
  private String email;

  @NotBlank(message = "VALIDATION_ERROR")
  private String password;
}
