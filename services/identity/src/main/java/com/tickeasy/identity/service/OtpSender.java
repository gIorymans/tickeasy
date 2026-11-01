package com.tickeasy.identity.service;

import com.tickeasy.identity.model.enums.OtpPurpose;

/**
 * Interface for dispatching one-time passwords (OTP). In Sprint 1, OTP is sent exclusively via
 * email through the Notification service.
 */
public interface OtpSender {

  /**
   * Send an OTP code to the recipient email.
   *
   * @param email destination email address
   * @param purpose business purpose for the OTP
   * @param otp plaintext OTP code
   * @param expiresInSeconds time-to-live for the OTP
   */
  void sendOtp(String email, OtpPurpose purpose, String otp, int expiresInSeconds);

  /**
   * Overload accepting purpose as a string name.
   *
   * @param email destination email address
   * @param purpose string representation of {@link OtpPurpose}
   * @param otp plaintext OTP code
   * @param expiresInSeconds time-to-live for the OTP
   */
  default void sendOtp(String email, String purpose, String otp, int expiresInSeconds) {
    sendOtp(email, OtpPurpose.valueOf(purpose), otp, expiresInSeconds);
  }
}
