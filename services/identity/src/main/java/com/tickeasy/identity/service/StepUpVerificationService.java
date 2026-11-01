package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.ConfirmStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.request.CreateStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.response.StepUpConfirmationResponse;
import com.tickeasy.identity.model.dto.response.StepUpVerificationResponse;
import com.tickeasy.identity.model.enums.StepUpAction;
import java.util.UUID;

/** Creates, confirms, and consumes short-lived step-up verification credentials. */
public interface StepUpVerificationService {

  /** Creates an email OTP challenge for a supported sensitive action. */
  StepUpVerificationResponse createChallenge(
      UUID accountId, CreateStepUpVerificationRequest request);

  /** Confirms an OTP challenge and returns a short-lived, single-use verification token. */
  StepUpConfirmationResponse confirmChallenge(
      UUID accountId, UUID verificationId, ConfirmStepUpVerificationRequest request);

  /** Consumes a verification token when its account and action match the protected operation. */
  void consumeToken(UUID accountId, StepUpAction action, String verificationToken);
}
