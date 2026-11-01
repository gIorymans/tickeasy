package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.PasswordResetConfirmRequest;
import com.tickeasy.identity.model.dto.PasswordResetConfirmResponse;
import com.tickeasy.identity.model.dto.PasswordResetRequest;
import com.tickeasy.identity.model.dto.PasswordResetResponse;

public interface PasswordResetService {

  /** Sends a reset OTP when the normalized email belongs to an active account. */
  PasswordResetResponse requestReset(PasswordResetRequest request);

  /** Consumes a reset OTP, updates the password, and revokes every refresh token. */
  PasswordResetConfirmResponse confirmReset(PasswordResetConfirmRequest request);
}
