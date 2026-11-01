package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;

/**
 * Service responsible for creating tokens, managing refresh tokens in Redis, and building
 * authenticated session responses.
 */
public interface AuthSessionTokenService {

  /**
   * Generates a new session with access token and refresh token for the given account.
   *
   * @param account the authenticated account
   * @return session response containing tokens and account profile
   */
  AuthSessionResponse createSession(Account account);
}
