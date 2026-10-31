package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.AuthSessionResponse;
import com.tickeasy.identity.model.dto.ConfirmEmailVerificationRequest;
import com.tickeasy.identity.model.dto.RegistrationRequest;
import com.tickeasy.identity.model.dto.RegistrationResponse;
import com.tickeasy.identity.model.dto.SendEmailVerificationRequest;
import com.tickeasy.identity.model.dto.SendEmailVerificationResponse;

/** Service orchestrating account registration and email OTP verification. */
public interface RegistrationService {

  /**
   * Initiates account registration by validating email availability, hashing password, storing
   * pending registration details in Redis, and dispatching an email OTP.
   *
   * @param request registration input details
   * @return response indicating registration status and OTP expiration
   */
  RegistrationResponse register(RegistrationRequest request);

  /**
   * Resends an email OTP for an existing pending registration.
   *
   * @param request email verification request
   * @return response confirming dispatch and OTP expiration
   */
  SendEmailVerificationResponse resendVerification(SendEmailVerificationRequest request);

  /**
   * Confirms email OTP, persists the active account record in the database, and issues an
   * authentication session.
   *
   * @param request confirmation details containing email and OTP code
   * @return authentication session with access and refresh tokens
   */
  AuthSessionResponse confirmVerification(ConfirmEmailVerificationRequest request);
}
