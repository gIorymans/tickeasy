package com.tickeasy.identity.model.dto.request;

import com.tickeasy.identity.model.enums.StepUpAction;
import com.tickeasy.identity.model.enums.VerificationChannel;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateStepUpVerificationRequest {

  @NotNull(message = "VALIDATION_ERROR")
  private VerificationChannel channel;

  @NotNull(message = "VALIDATION_ERROR")
  private StepUpAction action;
}
