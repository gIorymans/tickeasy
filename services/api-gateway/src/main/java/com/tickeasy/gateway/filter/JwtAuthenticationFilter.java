package com.tickeasy.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.util.List;
import javax.crypto.SecretKey;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Slf4j
@Component
public class JwtAuthenticationFilter implements GlobalFilter, Ordered {

  @Value("${jwt.secret}")
  private String jwtSecret;

  // Public routes that don't require authentication
  private static final List<String> OPEN_ENDPOINTS =
      List.of("/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/register");

  public JwtAuthenticationFilter() {}

  private SecretKey getSigningKey() {
    return Keys.hmacShaKeyFor(jwtSecret.getBytes());
  }

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
    ServerHttpRequest request = exchange.getRequest();
    String path = request.getURI().getPath();

    // 1. Check if route is open
    if (OPEN_ENDPOINTS.stream().anyMatch(path::contains)) {
      return chain.filter(exchange);
    }

    // 2. Get token from header
    String token = extractJwtFromRequest(request);
    if (token == null) {
      return unauthenticated(exchange, "Missing Authorization header");
    }

    // 3. Validate Token & Extract Claims
    try {
      Claims claims =
          Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(token).getPayload();

      String userId = claims.getSubject();
      String role = claims.get("role", String.class);

      // 4. Mutate Request to add Headers
      ServerHttpRequest mutatedRequest =
          exchange
              .getRequest()
              .mutate()
              .header("X-User-Id", userId)
              .header("X-User-Role", role)
              .build();

      ServerWebExchange mutatedExchange = exchange.mutate().request(mutatedRequest).build();
      return chain.filter(mutatedExchange);

    } catch (Exception e) {
      log.error("JWT validation failed: {}", e.getMessage());
      return unauthenticated(exchange, "Invalid or expired token");
    }
  }

  private String extractJwtFromRequest(ServerHttpRequest request) {
    String bearerToken = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
    if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
      return bearerToken.substring(7);
    }
    return null;
  }

  private Mono<Void> unauthenticated(ServerWebExchange exchange, String message) {
    log.warn("Authentication failed: {}", message);
    exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
    return Mono.error(new com.tickeasy.common.exception.UnauthorizedException(message));
  }

  @Override
  public int getOrder() {
    return -100;
  }
}
