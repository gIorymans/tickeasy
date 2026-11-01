package com.tickeasy.identity.client;

import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.config.GoogleOAuthProperties;
import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.response.GoogleTokenResponse;
import com.tickeasy.identity.model.dto.response.GoogleUserInfoResponse;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
@RequiredArgsConstructor
public class GoogleOAuthClient {

  private final RestClient.Builder restClientBuilder;
  private final GoogleOAuthProperties properties;

  /** Exchanges a Google authorization code for a verified Google profile. */
  public GoogleOAuthProfile exchangeCode(String code) {
    if (properties.isMockEnabled()) {
      return createMockProfile(code);
    }

    try {
      GoogleTokenResponse tokenResponse = requestToken(code);
      if (tokenResponse == null || !StringUtils.hasText(tokenResponse.getAccessToken())) {
        throw new UnauthorizedException();
      }

      GoogleUserInfoResponse userInfo =
          restClientBuilder
              .build()
              .get()
              .uri(properties.getUserInfoUri())
              .headers(headers -> headers.setBearerAuth(tokenResponse.getAccessToken()))
              .retrieve()
              .body(GoogleUserInfoResponse.class);

      if (userInfo == null
          || !userInfo.isEmailVerified()
          || !StringUtils.hasText(userInfo.getSub())
          || !StringUtils.hasText(userInfo.getEmail())) {
        throw new UnauthorizedException();
      }

      return GoogleOAuthProfile.builder()
          .googleId(userInfo.getSub())
          .email(userInfo.getEmail().trim().toLowerCase(Locale.ROOT))
          .fullName(userInfo.getName())
          .avatarUrl(userInfo.getPicture())
          .build();
    } catch (RestClientException exception) {
      throw new UnauthorizedException();
    }
  }

  private GoogleTokenResponse requestToken(String code) {
    MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
    form.add("code", code);
    form.add("client_id", properties.getClientId());
    form.add("client_secret", properties.getClientSecret());
    form.add("redirect_uri", properties.getRedirectUri());
    form.add("grant_type", "authorization_code");

    return restClientBuilder
        .build()
        .post()
        .uri(properties.getTokenUri())
        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
        .body(form)
        .retrieve()
        .body(GoogleTokenResponse.class);
  }

  private GoogleOAuthProfile createMockProfile(String code) {
    String normalizedEmail = code.trim().toLowerCase(Locale.ROOT);
    if (!normalizedEmail.contains("@")) {
      throw new UnauthorizedException();
    }

    String localPart = normalizedEmail.substring(0, normalizedEmail.indexOf('@'));
    return GoogleOAuthProfile.builder()
        .googleId("mock-" + normalizedEmail)
        .email(normalizedEmail)
        .fullName(localPart)
        .build();
  }
}
