package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.AuthResponse;
import com.tickeasy.identity.model.dto.LoginRequest;
import com.tickeasy.identity.model.entity.User;
import com.tickeasy.identity.repository.UserRepository;
import com.tickeasy.identity.service.AuthService;
import io.jsonwebtoken.Claims;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtTokenProvider tokenProvider;
  private final RedisService redisService;

  @Override
  public AuthResponse login(LoginRequest request) {
    User user =
        userRepository
            .findByEmail(request.getEmail())
            .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));

    if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
      throw new UnauthorizedException("Invalid email or password");
    }

    if (user.getStatus() != User.UserStatus.ACTIVE) {
      throw new UnauthorizedException("Account is disabled");
    }

    String accessToken = tokenProvider.generateAccessToken(user.getId(), user.getRole().name());
    String refreshToken = tokenProvider.generateRefreshToken(user.getId());

    // Store refresh token in Redis (Optional: to allow revoking)
    redisService.setWithTTL("refresh_token:" + user.getId(), refreshToken, 7, TimeUnit.DAYS);

    return AuthResponse.builder().accessToken(accessToken).refreshToken(refreshToken).build();
  }

  @Override
  public AuthResponse refresh(String refreshToken) {
    try {
      Claims claims = tokenProvider.getClaimsFromToken(refreshToken);
      UUID userId = UUID.fromString(claims.getSubject());

      // Check if refresh token is valid in Redis
      String storedToken = (String) redisService.get("refresh_token:" + userId);
      if (storedToken == null || !storedToken.equals(refreshToken)) {
        throw new UnauthorizedException("Invalid refresh token");
      }

      User user =
          userRepository
              .findById(userId)
              .orElseThrow(() -> new UnauthorizedException("User not found"));

      String newAccessToken =
          tokenProvider.generateAccessToken(user.getId(), user.getRole().name());
      String newRefreshToken = tokenProvider.generateRefreshToken(user.getId());

      redisService.setWithTTL("refresh_token:" + user.getId(), newRefreshToken, 7, TimeUnit.DAYS);

      return AuthResponse.builder()
          .accessToken(newAccessToken)
          .refreshToken(newRefreshToken)
          .build();

    } catch (Exception e) {
      throw new UnauthorizedException("Invalid refresh token");
    }
  }

  @Override
  public void logout(String refreshToken) {
    if (refreshToken == null || refreshToken.isBlank()) {
      return;
    }
    try {
      Claims claims = tokenProvider.getClaimsFromToken(refreshToken);
      UUID userId = UUID.fromString(claims.getSubject());
      redisService.delete("refresh_token:" + userId);
    } catch (Exception e) {
      // Ignore if refresh token is invalid or expired
    }
  }
}
