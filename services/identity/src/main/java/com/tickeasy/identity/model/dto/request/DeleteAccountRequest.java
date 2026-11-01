package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class DeleteAccountRequest {

  @Size(max = 500, message = "VALIDATION_ERROR")
  private String reason;
}
