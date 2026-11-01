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
public class StepUpVerificationToken {

  private UUID accountId;
  private StepUpAction action;
}
