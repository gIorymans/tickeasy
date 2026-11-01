package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.GoogleAuthorizationResponse;
import com.tickeasy.identity.model.dto.response.GoogleOAuthExchangeResponse;
import java.net.URI;

public interface GoogleOAuthService {

  /** Creates a single-use OAuth state and the Google authorization URL. */
  GoogleAuthorizationResponse createAuthorization(String redirectUri, String returnUrl);

  /** Consumes Google state and returns a redirect carrying only a short-lived handoff code. */
  URI handleCallback(String code, String state);

  /** Atomically consumes a handoff code and creates the Tickeasy authentication session. */
  GoogleOAuthExchangeResponse exchange(String code);
}
