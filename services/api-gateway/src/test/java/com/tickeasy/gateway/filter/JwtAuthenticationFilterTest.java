package com.tickeasy.gateway.filter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.gateway.config.GatewayAuthProperties;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.data.redis.connection.ReactiveRedisConnectionFactory;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

class JwtAuthenticationFilterTest {

  private static final String SECRET =
      "aVeryLongSecretKeyForJwtAuthenticationInTickeasyApp1234567890";
  private final SecretKey signingKey = Keys.hmacShaKeyFor(SECRET.getBytes());

  private GatewayAuthProperties authProperties;
  private Map<String, Boolean> redisStorage;
  private boolean simulateRedisError;
  private SimpleMeterRegistry meterRegistry;
  private ReactiveRedisConnectionFactory connectionFactory;

  @BeforeEach
  void setUp() {
    authProperties = new GatewayAuthProperties();
    GatewayAuthProperties.PublicEndpoint publicSessions =
        new GatewayAuthProperties.PublicEndpoint();
    publicSessions.setMethod("POST");
    publicSessions.setPath("/api/v1/sessions");

    GatewayAuthProperties.PublicEndpoint publicCities = new GatewayAuthProperties.PublicEndpoint();
    publicCities.setMethod("GET");
    publicCities.setPath("/api/v1/cities");

    authProperties.setPublicEndpoints(List.of(publicSessions, publicCities));
    redisStorage = new ConcurrentHashMap<>();
    simulateRedisError = false;
    meterRegistry = new SimpleMeterRegistry();

    connectionFactory =
        (ReactiveRedisConnectionFactory)
            Proxy.newProxyInstance(
                ReactiveRedisConnectionFactory.class.getClassLoader(),
                new Class<?>[] {ReactiveRedisConnectionFactory.class},
                (proxy, method, args) -> null);
  }

  private ReactiveStringRedisTemplate createStubRedisTemplate() {
    return new ReactiveStringRedisTemplate(connectionFactory) {
      @Override
      public Mono<Boolean> hasKey(String key) {
        if (simulateRedisError) {
          return Mono.error(new RuntimeException("Redis connection refused"));
        }
        return Mono.just(redisStorage.getOrDefault(key, Boolean.FALSE));
      }
    };
  }

  private String createJwt(String jti, String userId, List<String> roles, String orgId) {
    var builder =
        Jwts.builder()
            .id(jti)
            .subject(userId)
            .claim("roles", roles)
            .claim("role", roles.isEmpty() ? null : roles.get(0));
    if (orgId != null) {
      builder.claim("orgId", orgId);
    }
    return builder.signWith(signingKey).compact();
  }

  @Test
  void filter_publicEndpoint_allowsWithoutTokenAndStripsIdentityHeaders() {
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    MockServerHttpRequest request =
        MockServerHttpRequest.post("/api/v1/sessions")
            .header("X-User-Id", "spoofed-user")
            .header("X-User-Roles", "PLATFORM_ADMIN")
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    AtomicReference<ServerWebExchange> filteredExchange = new AtomicReference<>();
    GatewayFilterChain chain =
        ex -> {
          filteredExchange.set(ex);
          return Mono.empty();
        };

    filter.filter(exchange, chain).block();

    assertThat(filteredExchange.get()).isNotNull();
    HttpHeaders headers = filteredExchange.get().getRequest().getHeaders();
    assertThat(headers.containsKey("X-User-Id")).isFalse();
    assertThat(headers.containsKey("X-User-Roles")).isFalse();
  }

  @Test
  void filter_missingAuthorizationHeader_returnsUnauthorized() {
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/accounts/me").build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    GatewayFilterChain chain = ex -> Mono.empty();

    assertThatThrownBy(() -> filter.filter(exchange, chain).block())
        .isInstanceOf(UnauthorizedException.class);
  }

  @Test
  void filter_invalidJwtToken_returnsUnauthorized() {
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    MockServerHttpRequest request =
        MockServerHttpRequest.get("/api/v1/accounts/me")
            .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.jwt.token")
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    GatewayFilterChain chain = ex -> Mono.empty();

    assertThatThrownBy(() -> filter.filter(exchange, chain).block())
        .isInstanceOf(UnauthorizedException.class);
  }

  @Test
  void filter_validJwt_notBlacklisted_passesAndSetsHeaders() {
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    String jti = UUID.randomUUID().toString();
    String userId = UUID.randomUUID().toString();
    String orgId = UUID.randomUUID().toString();
    String token = createJwt(jti, userId, List.of("CUSTOMER", "ORG_MANAGER"), orgId);

    MockServerHttpRequest request =
        MockServerHttpRequest.get("/api/v1/accounts/me")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    AtomicReference<ServerWebExchange> filteredExchange = new AtomicReference<>();
    GatewayFilterChain chain =
        ex -> {
          filteredExchange.set(ex);
          return Mono.empty();
        };

    filter.filter(exchange, chain).block();

    assertThat(filteredExchange.get()).isNotNull();
    HttpHeaders headers = filteredExchange.get().getRequest().getHeaders();
    assertThat(headers.getFirst("X-User-Id")).isEqualTo(userId);
    assertThat(headers.getFirst("X-User-Roles")).contains("CUSTOMER", "ORG_MANAGER");
    assertThat(headers.getFirst("X-Organization-Id")).isEqualTo(orgId);
    assertThat(
            filteredExchange.get().<String>getAttribute(JwtAuthenticationFilter.USER_ID_ATTRIBUTE))
        .isEqualTo(userId);
  }

  @Test
  void filter_blacklistedToken_returnsUnauthorized() {
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    String jti = UUID.randomUUID().toString();
    String userId = UUID.randomUUID().toString();
    redisStorage.put("identity:auth:bl:" + jti, Boolean.TRUE);

    String token = createJwt(jti, userId, List.of("CUSTOMER"), null);

    MockServerHttpRequest request =
        MockServerHttpRequest.get("/api/v1/accounts/me")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    GatewayFilterChain chain = ex -> Mono.empty();

    assertThatThrownBy(() -> filter.filter(exchange, chain).block())
        .isInstanceOf(UnauthorizedException.class)
        .hasMessageContaining("Token has been revoked");
  }

  @Test
  void filter_redisError_failOpenTrue_allowsRequest() {
    simulateRedisError = true;
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, true);

    String jti = UUID.randomUUID().toString();
    String userId = UUID.randomUUID().toString();
    String token = createJwt(jti, userId, List.of("CUSTOMER"), null);

    MockServerHttpRequest request =
        MockServerHttpRequest.get("/api/v1/accounts/me")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    AtomicReference<ServerWebExchange> filteredExchange = new AtomicReference<>();
    GatewayFilterChain chain =
        ex -> {
          filteredExchange.set(ex);
          return Mono.empty();
        };

    filter.filter(exchange, chain).block();

    assertThat(filteredExchange.get()).isNotNull();
    assertThat(filteredExchange.get().getRequest().getHeaders().getFirst("X-User-Id"))
        .isEqualTo(userId);
    // Both lookups fail: the revoked token and the locked account marker.
    assertThat(meterRegistry.counter("gateway.auth.blacklist.redis.errors").count()).isEqualTo(2.0);
  }

  @Test
  void filter_redisError_failOpenFalse_throwsServiceUnavailable() {
    simulateRedisError = true;
    JwtAuthenticationFilter filter =
        new JwtAuthenticationFilter(
            SECRET, authProperties, createStubRedisTemplate(), meterRegistry, false);

    String jti = UUID.randomUUID().toString();
    String userId = UUID.randomUUID().toString();
    String token = createJwt(jti, userId, List.of("CUSTOMER"), null);

    MockServerHttpRequest request =
        MockServerHttpRequest.get("/api/v1/accounts/me")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
            .build();
    MockServerWebExchange exchange = MockServerWebExchange.from(request);

    GatewayFilterChain chain = ex -> Mono.empty();

    assertThatThrownBy(() -> filter.filter(exchange, chain).block())
        .isInstanceOf(ResponseStatusException.class)
        .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
        .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    assertThat(meterRegistry.counter("gateway.auth.blacklist.redis.errors").count()).isPositive();
  }
}
