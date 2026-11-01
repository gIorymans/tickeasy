package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.RefreshTokenPayload;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.AuthSessionTokenService;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthSessionTokenServiceImpl implements AuthSessionTokenService {

  private static final String DEFAULT_ROLE = "CUSTOMER";
  private static final String PLATFORM_ADMIN_ROLE = "PLATFORM_ADMIN";
  private static final String RT_PREFIX = "identity:auth:rt:";
  private static final String USER_RTS_PREFIX = "identity:auth:user-rts:";

  private final JwtTokenProvider jwtTokenProvider;
  private final RedisService redisService;
  private final ObjectMapper objectMapper;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final RoleRepository roleRepository;

  private final SecureRandom secureRandom = new SecureRandom();

  @Override
  public AuthSessionResponse createSession(Account account) {
    List<String> roles = new ArrayList<>();
    roles.add(DEFAULT_ROLE);

    // Platform admin check
    boolean isPlatformStaff =
        !platformStaffRoleRepository.findByIdAccountId(account.getId()).isEmpty();
    if (isPlatformStaff) {
      roles.add(PLATFORM_ADMIN_ROLE);
    }

    // Organization membership check
    UUID activeOrgId = null;
    String activeOrgRole = null;
    List<OrganizationMembership> memberships =
        organizationMembershipRepository.findByAccountId(account.getId());
    Optional<OrganizationMembership> activeMembership =
        memberships.stream().filter(m -> m.getStatus() == MembershipStatus.ACTIVE).findFirst();

    if (activeMembership.isPresent()) {
      OrganizationMembership membership = activeMembership.get();
      activeOrgId = membership.getOrgId();
      Optional<Role> roleOpt = roleRepository.findById(membership.getRoleId());
      if (roleOpt.isPresent()) {
        activeOrgRole = roleOpt.get().getCode();
        if (!roles.contains(activeOrgRole)) {
          roles.add(activeOrgRole);
        }
      }
    }

    String primaryRole = DEFAULT_ROLE;
    if (isPlatformStaff) {
      primaryRole = PLATFORM_ADMIN_ROLE;
    } else if (activeOrgRole != null) {
      primaryRole = activeOrgRole;
    }

    String jti = UUID.randomUUID().toString();
    String accessToken =
        jwtTokenProvider.generateAccessToken(
            account.getId(), account.getEmail(), primaryRole, roles, activeOrgId, jti);

    byte[] randomBytes = new byte[64];
    secureRandom.nextBytes(randomBytes);
    String refreshToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
    String rtHash = HashUtils.sha256(refreshToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder()
            .accountId(account.getId())
            .email(account.getEmail())
            .jti(jti)
            .issuedAt(Instant.now().toString())
            .build();

    long refreshTtlSeconds = jwtTokenProvider.getRefreshExpirationMs() / 1000;
    try {
      String json = objectMapper.writeValueAsString(payload);
      redisService.setWithTTL(RT_PREFIX + rtHash, json, refreshTtlSeconds, TimeUnit.SECONDS);
    } catch (JsonProcessingException e) {
      log.error("Failed to serialize refresh token payload for account: {}", account.getId(), e);
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }

    String userRtsKey = USER_RTS_PREFIX + account.getId();
    redisService.sAdd(userRtsKey, rtHash);
    redisService.expire(userRtsKey, refreshTtlSeconds, TimeUnit.SECONDS);

    return AuthSessionResponse.builder()
        .accessToken(accessToken)
        .refreshToken(refreshToken)
        .tokenType("Bearer")
        .expiresIn(jwtTokenProvider.getJwtExpirationMs() / 1000)
        .account(
            AuthSessionResponse.AccountInfo.builder()
                .id(account.getId())
                .email(account.getEmail())
                .displayName(account.getDisplayName())
                .roles(roles)
                .organizationId(activeOrgId)
                .build())
        .build();
  }
}
