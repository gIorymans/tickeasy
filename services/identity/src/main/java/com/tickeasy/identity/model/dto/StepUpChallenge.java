package com.tickeasy.identity.model.dto;

import com.tickeasy.identity.model.enums.StepUpAction;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StepUpChallenge {

  private UUID accountId;
  private StepUpAction action;
  private String otpHash;
  private int attempts;
}
