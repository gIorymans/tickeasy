package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.StepUpAction;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StepUpConfirmationResponse {

  private String verificationToken;
  private StepUpAction action;
  private int expiresInSeconds;
}
