package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import java.util.UUID;

/** Rotates and revokes opaque refresh tokens stored in Redis. */
public interface RefreshTokenService {

  /**
   * Atomically consumes a refresh token and issues a replacement token pair.
   *
   * @param refreshToken refresh token to consume
   * @return replacement session
   */
  AuthSessionResponse refresh(String refreshToken);

  /** Revokes one refresh token when it belongs to the authenticated account. */
  void revoke(UUID accountId, String refreshToken);

  /** Revokes every refresh token belonging to an account. */
  void revokeAll(UUID accountId);
}
