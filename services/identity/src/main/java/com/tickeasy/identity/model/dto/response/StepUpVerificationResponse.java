package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.StepUpAction;
import com.tickeasy.identity.model.enums.VerificationChannel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StepUpVerificationResponse {

  private String verificationId;
  private VerificationChannel channel;
  private StepUpAction action;
  private int expiresInSeconds;
}
