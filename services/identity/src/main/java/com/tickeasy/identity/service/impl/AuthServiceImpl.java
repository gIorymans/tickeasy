package com.tickeasy.identity.service.impl;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.AuthResponse;
import com.tickeasy.identity.model.dto.LoginRequest;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AuthService;
import io.jsonwebtoken.Claims;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

  private final AccountRepository accountRepository;
  private final OrganizationMembershipRepository membershipRepository;
  private final RoleRepository roleRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtTokenProvider tokenProvider;
  private final RedisService redisService;

  @Override
  @Transactional(readOnly = true)
  public AuthResponse login(LoginRequest request) {
    Account account =
        accountRepository
            .findByEmail(request.getEmail())
            .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));

    if (account.getPasswordHash() == null
        || !passwordEncoder.matches(request.getPassword(), account.getPasswordHash())) {
      throw new UnauthorizedException("Invalid email or password");
    }

    if (account.getStatus() != AccountStatus.ACTIVE) {
      throw new UnauthorizedException("Account is disabled");
    }

    OrganizationMembership membership = activeMembership(account.getId());
    String role = roleFor(account.getId(), membership);
    String accessToken =
        tokenProvider.generateAccessToken(
            account.getId(), role, membership == null ? null : membership.getOrgId());
    String refreshToken = tokenProvider.generateRefreshToken(account.getId());

    // Store refresh token in Redis
    redisService.setWithTTL("refresh_token:" + account.getId(), refreshToken, 7, TimeUnit.DAYS);

    return AuthResponse.builder().accessToken(accessToken).refreshToken(refreshToken).build();
  }

  @Override
  @Transactional(readOnly = true)
  public AuthResponse refresh(String refreshToken) {
    try {
      Claims claims = tokenProvider.getClaimsFromToken(refreshToken);
      UUID accountId = UUID.fromString(claims.getSubject());

      // Check if refresh token is valid in Redis
      String storedToken = (String) redisService.get("refresh_token:" + accountId);
      if (storedToken == null || !storedToken.equals(refreshToken)) {
        throw new UnauthorizedException("Invalid refresh token");
      }

      Account account =
          accountRepository
              .findById(accountId)
              .orElseThrow(() -> new UnauthorizedException("User not found"));

      if (account.getStatus() != AccountStatus.ACTIVE) {
        throw new UnauthorizedException("Account is disabled");
      }

      OrganizationMembership membership = activeMembership(account.getId());
      String role = roleFor(account.getId(), membership);
      String newAccessToken =
          tokenProvider.generateAccessToken(
              account.getId(), role, membership == null ? null : membership.getOrgId());
      String newRefreshToken = tokenProvider.generateRefreshToken(account.getId());

      redisService.setWithTTL(
          "refresh_token:" + account.getId(), newRefreshToken, 7, TimeUnit.DAYS);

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
      UUID accountId = UUID.fromString(claims.getSubject());
      redisService.delete("refresh_token:" + accountId);
    } catch (Exception e) {
      // Ignore if refresh token is invalid or expired
    }
  }

  private OrganizationMembership activeMembership(UUID accountId) {
    return membershipRepository.findByAccountId(accountId).stream()
        .filter(m -> m.getStatus() == MembershipStatus.ACTIVE)
        .findFirst()
        .orElse(null);
  }

  /** Platform staff act across organizations, so their role wins over any membership. */
  private String roleFor(UUID accountId, OrganizationMembership membership) {
    return platformStaffRoleRepository.findByIdAccountId(accountId).stream()
        .findFirst()
        .map(staff -> staff.getId().getRoleId())
        .or(() -> Optional.ofNullable(membership).map(OrganizationMembership::getRoleId))
        .flatMap(roleRepository::findById)
        .map(Role::getCode)
        .orElse(UserRole.ROLE_USER.name());
  }
}
