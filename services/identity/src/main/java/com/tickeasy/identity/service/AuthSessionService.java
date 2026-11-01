package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.LogoutSessionResponse;
import java.util.UUID;

/** Manages login and logout operations for authenticated sessions. */
public interface AuthSessionService {

  /**
   * Authenticates an account and issues a new token pair.
   *
   * @param request login credentials
   * @return the newly created session
   */
  AuthSessionResponse login(CreateSessionRequest request);

  /**
   * Revokes the current access token and the requested refresh-token scope.
   *
   * @param accountId authenticated account id
   * @param accessToken current access token
   * @param refreshToken optional refresh token; all account refresh tokens are revoked when absent
   * @return logout result
   */
  LogoutSessionResponse logout(UUID accountId, String accessToken, String refreshToken);
}
