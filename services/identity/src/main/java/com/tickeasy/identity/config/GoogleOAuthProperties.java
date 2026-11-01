package com.tickeasy.identity.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "tickeasy.auth.google")
public class GoogleOAuthProperties {

  private String clientId;
  private String clientSecret;
  private String redirectUri;
  private String authorizationUri = "https://accounts.google.com/o/oauth2/v2/auth";
  private String tokenUri = "https://oauth2.googleapis.com/token";
  private String userInfoUri = "https://openidconnect.googleapis.com/v1/userinfo";
  private String webCallbackUri = "http://localhost:3000/api/identity/oauth/google/callback";
  private Duration handoffTtl = Duration.ofSeconds(60);
  private boolean mockEnabled;
}
