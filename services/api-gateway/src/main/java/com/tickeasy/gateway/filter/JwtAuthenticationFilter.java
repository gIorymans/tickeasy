package com.tickeasy.gateway.filter;

import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.gateway.config.GatewayAuthProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.Collection;
import java.util.List;
import javax.crypto.SecretKey;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

@Slf4j
@Component
public class JwtAuthenticationFilter implements GlobalFilter, Ordered {

  /** Exchange attribute holding the authenticated account id, used by later filters. */
  public static final String USER_ID_ATTRIBUTE = "tickeasy.userId";

  public static final String USER_ID_HEADER = "X-User-Id";
  public static final String USER_ROLES_HEADER = "X-User-Roles";
  public static final String ORGANIZATION_ID_HEADER = "X-Organization-Id";

  private static final String BLACKLIST_KEY_PREFIX = "identity:auth:bl:";

  /** Written by Identity while an account is locked; see AdminAccountServiceImpl. */
  private static final String LOCKED_ACCOUNT_KEY_PREFIX = "identity:auth:locked:";

  /** Single role from the Identity {@code role} claim, kept alongside {@code X-User-Roles}. */
  public static final String USER_ROLE_HEADER = "X-User-Role";

  private final SecretKey signingKey;
  private final List<PublicEndpointMatcher> publicEndpoints;
  private final String sessionCookieName;
  private final ReactiveStringRedisTemplate redisTemplate;
  private final MeterRegistry meterRegistry;
  private final boolean blacklistFailOpen;

  public JwtAuthenticationFilter(
      @Value("${jwt.secret}") String jwtSecret,
      GatewayAuthProperties authProperties,
      @Autowired(required = false) ReactiveStringRedisTemplate redisTemplate,
      @Autowired(required = false) MeterRegistry meterRegistry,
      @Value(
              "${gateway.auth.blacklist-fail-open:${tickeasy.gateway.auth.blacklist-fail-open:true}}")
          boolean blacklistFailOpen) {
    this.signingKey = Keys.hmacShaKeyFor(jwtSecret.getBytes());
    this.publicEndpoints =
        authProperties.getPublicEndpoints().stream().map(PublicEndpointMatcher::of).toList();
    this.sessionCookieName = authProperties.getSessionCookieName();
    this.redisTemplate = redisTemplate;
    this.meterRegistry = meterRegistry;
    this.blacklistFailOpen = blacklistFailOpen;
  }

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
    return authenticate(exchange).flatMap(chain::filter);
  }

  /**
   * Strips client-supplied identity headers and, unless the endpoint is public, validates the JWT
   * and forwards its claims as identity headers.
   *
   * @param exchange current exchange
   * @return exchange carrying the trusted identity headers and the {@link #USER_ID_ATTRIBUTE}
   *     attribute; errors with {@link UnauthorizedException} when the token is missing or invalid
   */
  public Mono<ServerWebExchange> authenticate(ServerWebExchange exchange) {
    // Identity headers are trusted by downstream services, so client-supplied values must never
    // pass through, including on public endpoints.
    ServerHttpRequest.Builder requestBuilder =
        exchange
            .getRequest()
            .mutate()
            .headers(
                headers -> {
                  headers.remove(USER_ID_HEADER);
                  headers.remove(USER_ROLES_HEADER);
                  headers.remove(USER_ROLE_HEADER);
                  headers.remove(ORGANIZATION_ID_HEADER);
                });

    if (isPublic(exchange.getRequest())) {
      return Mono.just(exchange.mutate().request(requestBuilder.build()).build());
    }

    String token = extractJwtFromRequest(exchange.getRequest());
    if (token == null) {
      return unauthenticated(exchange, "Missing Authorization header");
    }

    Claims claims;
    try {
      claims = Jwts.parser().verifyWith(signingKey).build().parseSignedClaims(token).getPayload();
    } catch (Exception e) {
      log.warn("JWT validation failed: {}", e.getMessage());
      return unauthenticated(exchange, "Invalid or expired token");
    }

    String userId = claims.getSubject();
    if (!StringUtils.hasText(userId)) {
      return unauthenticated(exchange, "Invalid or expired token");
    }
    String jti = claims.getId();
    Mono<Boolean> blacklistCheck = Mono.just(false);
    if (StringUtils.hasText(jti)) {
      blacklistCheck = isKeyPresent(BLACKLIST_KEY_PREFIX + jti);
    }
    // Identity sets this marker when platform staff lock the account, so tokens issued before
    // the lock stop working at the next request instead of at their expiry.
    Mono<Boolean> lockedCheck = isKeyPresent(LOCKED_ACCOUNT_KEY_PREFIX + userId);

    return lockedCheck
        .zipWith(blacklistCheck)
        .flatMap(
            flags -> {
              if (Boolean.TRUE.equals(flags.getT1())) {
                return unauthenticated(exchange, "Account is locked");
              }
              if (Boolean.TRUE.equals(flags.getT2())) {
                return unauthenticated(exchange, "Token has been revoked");
              }

              requestBuilder.header(USER_ID_HEADER, userId);
              String roles = extractRoles(claims);
              if (StringUtils.hasText(roles)) {
                requestBuilder.header(USER_ROLES_HEADER, roles);
              }
              String role = claims.get("role", String.class);
              if (StringUtils.hasText(role)) {
                requestBuilder.header(USER_ROLE_HEADER, role);
              }
              String organizationId = claims.get("orgId", String.class);
              if (StringUtils.hasText(organizationId)) {
                requestBuilder.header(ORGANIZATION_ID_HEADER, organizationId);
              }

              ServerWebExchange mutatedExchange =
                  exchange.mutate().request(requestBuilder.build()).build();
              mutatedExchange.getAttributes().put(USER_ID_ATTRIBUTE, userId);
              return Mono.just(mutatedExchange);
            });
  }

  /** Checks one Redis key, honouring the fail-open setting when Redis is unavailable. */
  private Mono<Boolean> isKeyPresent(String key) {
    if (redisTemplate == null) {
      return Mono.just(false);
    }
    return redisTemplate
        .hasKey(key)
        .onErrorResume(
            e -> {
              log.error("Redis error while checking token blacklist for key {}", key, e);
              if (meterRegistry != null) {
                meterRegistry.counter("gateway.auth.blacklist.redis.errors").increment();
              }
              if (blacklistFailOpen) {
                return Mono.just(false);
              }
              return Mono.error(
                  new ResponseStatusException(
                      HttpStatus.SERVICE_UNAVAILABLE,
                      "Authentication service temporarily unavailable"));
            });
  }

  private boolean isPublic(ServerHttpRequest request) {
    PathContainer path = request.getPath().pathWithinApplication();
    return publicEndpoints.stream().anyMatch(m -> m.matches(request.getMethod(), path));
  }

  /** Reads roles from the {@code roles} list claim or the single {@code role} claim. */
  private static String extractRoles(Claims claims) {
    Object roles = claims.get("roles");
    if (roles instanceof Collection<?> collection) {
      return String.join(",", collection.stream().map(String::valueOf).toList());
    }
    return claims.get("role", String.class);
  }

  private String extractJwtFromRequest(ServerHttpRequest request) {
    String bearerToken = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
    if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
      return bearerToken.substring(7);
    }
    HttpCookie sessionCookie =
        StringUtils.hasText(sessionCookieName)
            ? request.getCookies().getFirst(sessionCookieName)
            : null;
    if (sessionCookie != null && StringUtils.hasText(sessionCookie.getValue())) {
      return sessionCookie.getValue();
    }
    return null;
  }

  private Mono<ServerWebExchange> unauthenticated(ServerWebExchange exchange, String message) {
    log.warn("Authentication failed: {}", message);
    exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
    return Mono.error(new UnauthorizedException(message));
  }

  @Override
  public int getOrder() {
    return -100;
  }

  private record PublicEndpointMatcher(HttpMethod method, PathPattern pattern) {

    static PublicEndpointMatcher of(GatewayAuthProperties.PublicEndpoint endpoint) {
      HttpMethod method =
          StringUtils.hasText(endpoint.getMethod())
              ? HttpMethod.valueOf(endpoint.getMethod().toUpperCase())
              : null;
      return new PublicEndpointMatcher(
          method, PathPatternParser.defaultInstance.parse(endpoint.getPath()));
    }

    boolean matches(HttpMethod requestMethod, PathContainer path) {
      return (method == null || method.equals(requestMethod)) && pattern.matches(path);
    }
  }
}
