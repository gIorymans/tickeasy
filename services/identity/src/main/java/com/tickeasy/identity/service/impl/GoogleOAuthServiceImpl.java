package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.client.GoogleOAuthClient;
import com.tickeasy.identity.config.GoogleOAuthProperties;
import com.tickeasy.identity.model.dto.GoogleOAuthHandoffPayload;
import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.GoogleOAuthStatePayload;
import com.tickeasy.identity.model.dto.response.GoogleAuthorizationResponse;
import com.tickeasy.identity.model.dto.response.GoogleOAuthExchangeResponse;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.GoogleOAuthAccountService;
import com.tickeasy.identity.service.GoogleOAuthService;
import java.net.URI;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.util.UriComponentsBuilder;

@Slf4j
@Service
@RequiredArgsConstructor
public class GoogleOAuthServiceImpl implements GoogleOAuthService {

  private static final String STATE_PREFIX = "identity:oauth:state:";
  private static final String HANDOFF_PREFIX = "identity:oauth:handoff:";
  private static final long STATE_TTL_MINUTES = 5L;
  private static final int HANDOFF_CODE_BYTES = 32;
  private static final int MAX_RETURN_URL_LENGTH = 2048;
  private static final String DEFAULT_RETURN_URL = "/";
  private static final String CODE_PARAM = "code";
  private static final String ERROR_PARAM = "error";
  private static final String GOOGLE_ACCESS_DENIED = "access_denied";
  private static final String ERROR_CANCELLED = "cancelled";
  private static final String ERROR_LOCKED = "locked";
  private static final String ERROR_FAILED = "failed";

  private final RedisService redisService;
  private final GoogleOAuthProperties properties;
  private final GoogleOAuthClient googleOAuthClient;
  private final GoogleOAuthAccountService googleOAuthAccountService;
  private final ObjectMapper objectMapper;

  private final SecureRandom secureRandom = new SecureRandom();

  @Override
  public GoogleAuthorizationResponse createAuthorization(String redirectUri, String returnUrl) {
    validateRedirectUri(redirectUri);
    if (!properties.isMockEnabled() && !StringUtils.hasText(properties.getClientId())) {
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }

    String state = randomCode();
    GoogleOAuthStatePayload statePayload =
        GoogleOAuthStatePayload.builder().returnUrl(validateReturnUrl(returnUrl)).build();
    redisService.setWithTTL(
        STATE_PREFIX + state,
        serialize(statePayload, "OAuth state"),
        STATE_TTL_MINUTES,
        TimeUnit.MINUTES);

    String authorizationUrl =
        UriComponentsBuilder.fromUriString(properties.getAuthorizationUri())
            .queryParam("client_id", properties.getClientId())
            .queryParam("redirect_uri", properties.getRedirectUri())
            .queryParam("response_type", "code")
            .queryParam("scope", "openid email profile")
            .queryParam("state", state)
            .build()
            .encode()
            .toUriString();

    return GoogleAuthorizationResponse.builder()
        .authorizationUrl(authorizationUrl)
        .state(state)
        .build();
  }

  @Override
  public URI handleCallback(String code, String state, String error) {
    if (StringUtils.hasText(error)) {
      consumeState(state);
      return webCallback(
          ERROR_PARAM, GOOGLE_ACCESS_DENIED.equals(error) ? ERROR_CANCELLED : ERROR_FAILED);
    }

    try {
      return webCallback(CODE_PARAM, issueHandoffCode(code, state));
    } catch (BusinessException exception) {
      log.warn("Google OAuth callback rejected: {}", exception.getErrorCode());
      boolean locked = exception.getErrorCode() == ErrorCode.AUTH_ACCOUNT_LOCKED;
      return webCallback(ERROR_PARAM, locked ? ERROR_LOCKED : ERROR_FAILED);
    } catch (RuntimeException exception) {
      log.error("Google OAuth callback failed", exception);
      return webCallback(ERROR_PARAM, ERROR_FAILED);
    }
  }

  private String issueHandoffCode(String code, String state) {
    Object storedState = consumeState(state);
    if (storedState == null || !StringUtils.hasText(code)) {
      throw new UnauthorizedException();
    }

    GoogleOAuthStatePayload statePayload =
        deserialize(storedState, GoogleOAuthStatePayload.class, "OAuth state");
    GoogleOAuthProfile profile = googleOAuthClient.exchangeCode(code);
    GoogleOAuthHandoffPayload handoffPayload =
        GoogleOAuthHandoffPayload.builder()
            .accountId(googleOAuthAccountService.linkOrCreate(profile))
            .returnUrl(statePayload.getReturnUrl())
            .build();

    String handoffCode = randomCode();
    redisService.setWithTTL(
        HANDOFF_PREFIX + HashUtils.sha256(handoffCode),
        serialize(handoffPayload, "OAuth handoff"),
        properties.getHandoffTtl().toMillis(),
        TimeUnit.MILLISECONDS);
    return handoffCode;
  }

  /** Deletes the single-use state, so a cancelled or failed attempt cannot be replayed. */
  private Object consumeState(String state) {
    return StringUtils.hasText(state) ? redisService.getAndDelete(STATE_PREFIX + state) : null;
  }

  private URI webCallback(String param, String value) {
    return UriComponentsBuilder.fromUriString(properties.getWebCallbackUri())
        .queryParam(param, value)
        .build()
        .encode()
        .toUri();
  }

  @Override
  public GoogleOAuthExchangeResponse exchange(String code) {
    Object storedHandoff =
        redisService.getAndDelete(HANDOFF_PREFIX + HashUtils.sha256(code.trim()));
    if (storedHandoff == null) {
      throw new UnauthorizedException();
    }

    GoogleOAuthHandoffPayload handoff =
        deserialize(storedHandoff, GoogleOAuthHandoffPayload.class, "OAuth handoff");
    return GoogleOAuthExchangeResponse.builder()
        .session(googleOAuthAccountService.authenticate(handoff.getAccountId()))
        .returnUrl(handoff.getReturnUrl())
        .build();
  }

  private void validateRedirectUri(String redirectUri) {
    if (StringUtils.hasText(redirectUri) && !redirectUri.equals(properties.getRedirectUri())) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
  }

  private String validateReturnUrl(String returnUrl) {
    if (!StringUtils.hasText(returnUrl)) {
      return DEFAULT_RETURN_URL;
    }
    String normalized = returnUrl.trim();
    if (normalized.length() > MAX_RETURN_URL_LENGTH
        || !normalized.startsWith("/")
        || normalized.startsWith("//")
        || normalized.startsWith("/\\")) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    return normalized;
  }

  private String randomCode() {
    byte[] bytes = new byte[HANDOFF_CODE_BYTES];
    secureRandom.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private String serialize(Object value, String payloadName) {
    try {
      return objectMapper.writeValueAsString(value);
    } catch (JsonProcessingException exception) {
      log.error("Failed to serialize {} payload", payloadName);
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }

  private <T> T deserialize(Object storedValue, Class<T> type, String payloadName) {
    try {
      if (storedValue instanceof String json) {
        return objectMapper.readValue(json, type);
      }
      return objectMapper.convertValue(storedValue, type);
    } catch (IllegalArgumentException | JsonProcessingException exception) {
      log.warn("Stored {} payload is invalid", payloadName);
      throw new UnauthorizedException();
    }
  }
}
