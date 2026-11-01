package com.tickeasy.identity.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class JwtTokenProvider {

  @Value("${jwt.secret}")
  private String jwtSecret;

  @Value("${jwt.expiration-ms:900000}") // 15 mins default
  private long jwtExpirationMs;

  @Value("${jwt.refresh-expiration-ms:604800000}") // 7 days default
  private long refreshExpirationMs;

  private SecretKey getSigningKey() {
    return Keys.hmacShaKeyFor(jwtSecret.getBytes());
  }

  public long getJwtExpirationMs() {
    return jwtExpirationMs;
  }

  public long getRefreshExpirationMs() {
    return refreshExpirationMs;
  }

  /** Issues an access token with full identity claims conforming to the Sprint 1 specification. */
  public String generateAccessToken(
      UUID userId, String email, String primaryRole, List<String> roles, UUID orgId, String jti) {
    Date now = new Date();
    Date expiration = new Date(now.getTime() + jwtExpirationMs);

    return Jwts.builder()
        .id(jti)
        .subject(userId.toString())
        .claim("email", email)
        .claim("role", primaryRole)
        .claim("roles", roles)
        .claim("orgId", orgId == null ? null : orgId.toString())
        .issuedAt(now)
        .expiration(expiration)
        .signWith(getSigningKey(), Jwts.SIG.HS256)
        .compact();
  }

  /** Issues an access token; {@code orgId} is the account's active organization, or null. */
  public String generateAccessToken(UUID userId, String role, UUID orgId) {
    Date now = new Date();
    Date expiration = new Date(now.getTime() + jwtExpirationMs);

    return Jwts.builder()
        .subject(userId.toString())
        .claim("role", role)
        .claim("orgId", orgId == null ? null : orgId.toString())
        .issuedAt(now)
        .expiration(expiration)
        .signWith(getSigningKey(), Jwts.SIG.HS256)
        .compact();
  }

  public String generateRefreshToken(UUID userId) {
    Date now = new Date();
    Date expiration = new Date(now.getTime() + refreshExpirationMs);

    return Jwts.builder()
        .subject(userId.toString())
        .issuedAt(now)
        .expiration(expiration)
        .signWith(getSigningKey(), Jwts.SIG.HS256)
        .compact();
  }

  public Claims getClaimsFromToken(String token) {
    return Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(token).getPayload();
  }
}
