package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.client.GoogleOAuthClient;
import com.tickeasy.identity.config.GoogleOAuthProperties;
import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.GoogleAuthorizationResponse;
import com.tickeasy.identity.model.dto.response.GoogleOAuthExchangeResponse;
import com.tickeasy.identity.service.impl.GoogleOAuthServiceImpl;
import java.net.URI;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Google sign-in (account-authorization-business.md 2.1): the state and the handoff code are
 * single-use, and every callback outcome sends the browser back to the web app instead of showing a
 * raw API error.
 */
class GoogleOAuthServiceTest {

  private static final String WEB_CALLBACK =
      "http://localhost:3000/api/identity/oauth/google/callback";
  private static final GoogleOAuthProfile PROFILE =
      GoogleOAuthProfile.builder().googleId("google-1").email("buyer@gmail.com").build();

  /** In-memory Redis with the atomic get-and-delete the service relies on. */
  private static class FakeRedisService extends RedisService {
    final Map<String, Object> storage = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
      storage.put(key, value);
    }

    @Override
    public Object getAndDelete(String key) {
      return storage.remove(key);
    }
  }

  private FakeRedisService redis;
  private GoogleOAuthClient googleClient;
  private GoogleOAuthAccountService accountService;
  private GoogleOAuthServiceImpl service;

  @BeforeEach
  void setUp() {
    redis = new FakeRedisService();
    googleClient = mock(GoogleOAuthClient.class);
    accountService = mock(GoogleOAuthAccountService.class);

    GoogleOAuthProperties properties = new GoogleOAuthProperties();
    properties.setClientId("client-id");
    properties.setRedirectUri("http://localhost:8080/api/v1/oauth/google/callback");
    properties.setWebCallbackUri(WEB_CALLBACK);

    service =
        new GoogleOAuthServiceImpl(
            redis, properties, googleClient, accountService, new ObjectMapper());
  }

  private String startAuthorization(String returnUrl) {
    GoogleAuthorizationResponse response = service.createAuthorization(null, returnUrl);
    assertThat(response.getAuthorizationUrl()).contains("state=" + response.getState());
    return response.getState();
  }

  private static Map<String, String> queryOf(URI uri) {
    Map<String, String> query = new HashMap<>();
    UriComponentsBuilder.fromUri(uri)
        .build()
        .getQueryParams()
        .forEach((key, values) -> query.put(key, values.get(0)));
    return query;
  }

  @Test
  void callbackSucceedsOnceAndHandoffCodeIssuesSessionOnce() {
    UUID accountId = UUID.randomUUID();
    AuthSessionResponse session = AuthSessionResponse.builder().accessToken("access").build();
    when(googleClient.exchangeCode("google-code")).thenReturn(PROFILE);
    when(accountService.linkOrCreate(PROFILE)).thenReturn(accountId);
    when(accountService.authenticate(accountId)).thenReturn(session);
    String state = startAuthorization("/events/1");

    URI redirect = service.handleCallback("google-code", state, null);

    assertThat(redirect.toString()).startsWith(WEB_CALLBACK);
    String handoffCode = queryOf(redirect).get("code");
    assertThat(handoffCode).isNotBlank();

    GoogleOAuthExchangeResponse exchanged = service.exchange(handoffCode);
    assertThat(exchanged.getSession()).isSameAs(session);
    assertThat(exchanged.getReturnUrl()).isEqualTo("/events/1");

    // The handoff code is single-use.
    assertThatThrownBy(() -> service.exchange(handoffCode))
        .isInstanceOf(UnauthorizedException.class);
  }

  @Test
  void reusedStateRedirectsWithFailedError() {
    when(googleClient.exchangeCode(any())).thenReturn(PROFILE);
    when(accountService.linkOrCreate(PROFILE)).thenReturn(UUID.randomUUID());
    String state = startAuthorization("/");
    service.handleCallback("google-code", state, null);

    URI replay = service.handleCallback("google-code", state, null);

    assertThat(queryOf(replay)).containsEntry("error", "failed").doesNotContainKey("code");
  }

  @Test
  void unknownStateRedirectsWithFailedErrorWithoutCallingGoogle() {
    URI redirect = service.handleCallback("google-code", "forged-state", null);

    assertThat(queryOf(redirect)).containsEntry("error", "failed");
    verify(googleClient, never()).exchangeCode(any());
  }

  @Test
  void cancelledConsentRedirectsWithCancelledErrorAndConsumesState() {
    String state = startAuthorization("/");

    URI redirect = service.handleCallback(null, state, "access_denied");

    assertThat(queryOf(redirect)).containsEntry("error", "cancelled");
    assertThat(redis.storage).isEmpty();
    verify(googleClient, never()).exchangeCode(any());
  }

  @Test
  void otherGoogleErrorRedirectsWithFailedError() {
    URI redirect = service.handleCallback(null, startAuthorization("/"), "server_error");

    assertThat(queryOf(redirect)).containsEntry("error", "failed");
  }

  @Test
  void missingCodeRedirectsWithFailedError() {
    URI redirect = service.handleCallback(null, startAuthorization("/"), null);

    assertThat(queryOf(redirect)).containsEntry("error", "failed");
  }

  @Test
  void lockedAccountRedirectsWithLockedError() {
    when(googleClient.exchangeCode("google-code")).thenReturn(PROFILE);
    when(accountService.linkOrCreate(PROFILE))
        .thenThrow(new BusinessException(ErrorCode.AUTH_ACCOUNT_LOCKED));

    URI redirect = service.handleCallback("google-code", startAuthorization("/"), null);

    assertThat(queryOf(redirect)).containsEntry("error", "locked");
  }

  @Test
  void googleRejectingCodeRedirectsWithFailedError() {
    when(googleClient.exchangeCode("bad-code")).thenThrow(new UnauthorizedException());

    URI redirect = service.handleCallback("bad-code", startAuthorization("/"), null);

    assertThat(queryOf(redirect)).containsEntry("error", "failed");
  }

  @Test
  void externalReturnUrlIsRejected() {
    assertThatThrownBy(() -> service.createAuthorization(null, "//evil.example"))
        .isInstanceOf(BusinessException.class)
        .extracting(exception -> ((BusinessException) exception).getErrorCode())
        .isEqualTo(ErrorCode.VALIDATION_ERROR);
  }
}
